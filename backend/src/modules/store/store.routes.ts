import { Router } from 'express';
import { z } from 'zod';
import { env, getIntegrationsStatus } from '../../config/env.js';
import { prisma } from '../../db/prisma.js';
import { validateBody } from '../../middleware/security.js';
import { asyncHandler } from '../../utils/errors.js';
import { validateDeliveryCoverage } from '../../utils/pricing.js';

export const storeRouter = Router();

storeRouter.get(
  '/config',
  asyncHandler(async (_req, res) => {
    const [settings, categories] = await Promise.all([
      prisma.storeSettings.findUnique({ where: { id: 'default' } }),
      prisma.category.findMany({
        where: { isActive: true },
        orderBy: [{ displayOrder: 'asc' }, { name: 'asc' }],
      }),
    ]);

    const integrations = getIntegrationsStatus();
    const s = settings ?? {
      storeName: 'RetroPods',
      tagline: 'Precision-Curated New & Pre-Owned Apple iPods',
      supportEmail: 'support@retropods.in',
      whatsappNumber: env.WHATSAPP_SUPPORT_NUMBER,
      warehouseCity: 'Delhi',
      warehouseAddress: 'New Delhi, India',
      codAdvanceInr: 499,
      fullPaymentDiscountInr: 200,
      shippingFeeInr: 99,
      announcementBanner: null,
      announcementActive: false,
      delhiCheckoutEnabled: true,
      haryanaVisible: true,
      haryanaCheckoutEnabled: false,
      gstConfigured: false,
      gstin: null,
      gstLegalName: null,
      gstRegisteredState: null,
      gstProfessionalReviewed: false,
      noReturnPolicySummary: '',
      cancellationPolicySummary: '',
      shippingPolicySummary: '',
    };

    res.json({
      success: true,
      data: {
        store: {
          storeName: s.storeName,
          tagline: s.tagline,
          supportEmail: s.supportEmail,
          whatsappNumber: s.whatsappNumber || env.WHATSAPP_SUPPORT_NUMBER,
          warehouseCity: s.warehouseCity,
          warehouseAddress: s.warehouseAddress,
          codAdvanceInr: s.codAdvanceInr,
          fullPaymentDiscountInr: s.fullPaymentDiscountInr,
          shippingFeeInr: s.shippingFeeInr,
          announcementBanner: s.announcementBanner,
          announcementActive: s.announcementActive,
          noReturnPolicySummary: s.noReturnPolicySummary,
          cancellationPolicySummary: s.cancellationPolicySummary,
          shippingPolicySummary: s.shippingPolicySummary,
        },
        delivery: {
          currency: 'INR',
          delhiCheckoutEnabled: s.delhiCheckoutEnabled,
          haryanaVisible: s.haryanaVisible,
          haryanaCheckoutEnabled:
            s.haryanaCheckoutEnabled && s.gstConfigured && Boolean(s.gstin),
          gstConfigured: s.gstConfigured,
          interstateBlockedMessage:
            'Haryana delivery is visible for preview, but checkout is disabled until interstate GST configuration is completed.',
        },
        categories,
        integrations: {
          googleClientId: env.GOOGLE_CLIENT_ID || null,
          googleAuthEnabled: integrations.googleAuth.configured,
          paymentProvider: integrations.payment.activeProvider,
          paymentEnv: integrations.payment.environment,
          paymentConfigured: integrations.payment.configured,
          whatsappCloudConfigured: integrations.whatsappCloud.configured,
        },
      },
    });
  })
);

const coverageSchema = z.object({
  state: z.string().min(2).max(60),
  pinCode: z.string().trim().min(6).max(6),
});

storeRouter.post(
  '/check-delivery',
  validateBody(coverageSchema),
  asyncHandler(async (req, res) => {
    const settings = await prisma.storeSettings.findUnique({ where: { id: 'default' } });
    if (!settings) {
      return res.json({
        success: true,
        data: { eligible: false, message: 'Store settings not initialized.' },
      });
    }
    const result = validateDeliveryCoverage(req.body.state, req.body.pinCode, settings);
    res.json({
      success: true,
      data: {
        ...result,
        shippingFeeInr: settings.shippingFeeInr,
      },
    });
  })
);
