import { Router } from 'express';
import { z } from 'zod';
import { logger } from '../../config/logger.js';
import { prisma } from '../../db/prisma.js';
import { getPaymentGateway } from '../../integrations/payments/gatewayFactory.js';
import type { GatewayProviderName } from '../../integrations/payments/types.js';
import { validateBody } from '../../middleware/security.js';
import { BadRequestError, NotFoundError, UnauthorizedError, asyncHandler } from '../../utils/errors.js';
import { captureVerifiedPayment, recordFailedPayment } from '../checkout/checkout.service.js';

export const paymentsRouter = Router();

const verifySchema = z.object({
  gatewayOrderId: z.string().min(3),
  gatewayPaymentId: z.string().optional(),
  signature: z.string().optional(),
});

// Never trusts frontend success claims alone: always verifies HMAC signature & server-to-server gateway state
paymentsRouter.post(
  '/verify',
  validateBody(verifySchema),
  asyncHandler(async (req, res) => {
    const { gatewayOrderId, gatewayPaymentId, signature } = req.body as z.infer<typeof verifySchema>;
    const tx = await prisma.paymentTransaction.findUnique({
      where: { gatewayOrderId },
      include: { order: true },
    });
    if (!tx) {
      throw new NotFoundError('Payment transaction not found.');
    }

    if (tx.status === 'CAPTURED') {
      return res.json({
        success: true,
        data: {
          alreadyProcessed: true,
          verified: true,
          paid: true,
          orderNumber: tx.order.orderNumber,
          orderStatus: tx.order.orderStatus,
          paymentStatus: tx.order.paymentStatus,
        },
      });
    }

    const gateway = getPaymentGateway(tx.provider as GatewayProviderName);
    const verification = await gateway.verifyCallback({
      gatewayOrderId,
      gatewayPaymentId,
      signature,
    });

    if (!verification.verified) {
      throw new UnauthorizedError(
        `Payment verification failed (${verification.statusText}).`,
        'PAYMENT_VERIFICATION_FAILED'
      );
    }

    if (verification.failed) {
      await recordFailedPayment(gatewayOrderId, verification.statusText);
      return res.status(400).json({
        success: false,
        code: 'PAYMENT_FAILED',
        message: 'Payment failed or was cancelled at the gateway. No inventory was deducted.',
      });
    }

    if (!verification.paid) {
      return res.status(202).json({
        success: true,
        data: {
          verified: true,
          paid: false,
          statusText: verification.statusText,
          orderNumber: tx.order.orderNumber,
          message: 'Payment is still pending confirmation from gateway.',
        },
      });
    }

    const captured = await captureVerifiedPayment({
      gatewayOrderId,
      gatewayPaymentId: verification.gatewayPaymentId,
      verifiedAmountInr: verification.amountInr,
      signatureVerified: true,
      webhookVerified: false,
      rawSummary: verification.rawSummary,
    });

    res.json({
      success: true,
      data: {
        alreadyProcessed: captured.alreadyProcessed,
        verified: true,
        paid: true,
        orderNumber: captured.order.orderNumber,
        orderStatus: captured.order.orderStatus,
        paymentStatus: captured.order.paymentStatus,
      },
    });
  })
);

paymentsRouter.post(
  '/webhook/:provider',
  asyncHandler(async (req, res) => {
    const providerParam = req.params.provider?.toLowerCase();
    if (providerParam !== 'cashfree' && providerParam !== 'razorpay') {
      throw new BadRequestError('Unsupported payment webhook provider.');
    }
    const provider = providerParam as GatewayProviderName;
    const gateway = getPaymentGateway(provider);
    const rawBody = req.rawBody ?? Buffer.from(JSON.stringify(req.body ?? {}));

    const event = gateway.verifyWebhook(rawBody, req.headers);
    if (!event.signatureValid) {
      logger.warn('Rejected payment webhook with invalid HMAC signature', { provider });
      throw new UnauthorizedError('Invalid webhook signature.', 'INVALID_WEBHOOK_SIGNATURE');
    }

    if (event.eventType === 'PAYMENT_CAPTURED' && event.gatewayOrderId) {
      await captureVerifiedPayment({
        gatewayOrderId: event.gatewayOrderId,
        gatewayPaymentId: event.gatewayPaymentId,
        verifiedAmountInr: event.amountInr,
        signatureVerified: true,
        webhookVerified: true,
        rawSummary: event.rawSummary,
      });
    } else if (event.eventType === 'PAYMENT_FAILED' && event.gatewayOrderId) {
      await recordFailedPayment(event.gatewayOrderId, 'Gateway webhook reported failure');
    } else if (event.eventType === 'REFUND_PROCESSED') {
      if (event.gatewayOrderId || event.gatewayPaymentId) {
        const tx = await prisma.paymentTransaction.findFirst({
          where: event.gatewayOrderId
            ? { gatewayOrderId: event.gatewayOrderId }
            : { gatewayPaymentId: event.gatewayPaymentId },
        });
        if (tx) {
          await prisma.$transaction([
            prisma.paymentTransaction.update({
              where: { id: tx.id },
              data: {
                status: 'REFUNDED',
                refundId: event.refundId ?? tx.refundId,
                refundAmountInr: event.amountInr ?? tx.amountInr,
              },
            }),
            prisma.order.update({
              where: { id: tx.orderId },
              data: {
                paymentStatus: 'REFUNDED',
                refundedAmountInr: event.amountInr ?? tx.amountInr,
              },
            }),
          ]);
        }
      }
    }

    res.json({ success: true, received: true });
  })
);
