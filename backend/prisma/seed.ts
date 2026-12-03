import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { env } from '../src/config/env.js';

const prisma = new PrismaClient();

const INITIAL_CATEGORIES = [
  {
    name: 'iPod Classic',
    slug: 'ipod-classic',
    description:
      'Iconic click-wheel music players engineered for deep lossless libraries and enduring stainless-steel nostalgia.',
    heroTagline: 'A thousand songs in your pocket. Perfected.',
    displayOrder: 1,
  },
  {
    name: 'iPod Nano',
    slug: 'ipod-nano',
    description:
      'Featherlight anodized aluminum craftsmanship with crisp displays and unmistakable pocketable geometry.',
    heroTagline: 'Impossibly thin. Unmistakably iconic.',
    displayOrder: 2,
  },
  {
    name: 'iPod Shuffle',
    slug: 'ipod-shuffle',
    description:
      'Screen-free clip-and-go minimalism built for focus, motion, and tactile playback.',
    heroTagline: 'Clip it on. Tune out the noise.',
    displayOrder: 3,
  },
  {
    name: 'iPod Touch',
    slug: 'ipod-touch',
    description:
      'Multi-touch iOS media companions combining dedicated audio playback with portable apps and Wi-Fi.',
    heroTagline: 'Touchscreen brilliance. Dedicated audio soul.',
    displayOrder: 4,
  },
];

async function main() {
  console.log('Seeding RetroPods database (categories, store settings, and single admin account)...');

  for (const cat of INITIAL_CATEGORIES) {
    await prisma.category.upsert({
      where: { slug: cat.slug },
      update: {
        name: cat.name,
        description: cat.description,
        heroTagline: cat.heroTagline,
        displayOrder: cat.displayOrder,
      },
      create: cat,
    });
  }

  await prisma.storeSettings.upsert({
    where: { id: 'default' },
    update: {},
    create: {
      id: 'default',
      storeName: 'RetroPods',
      tagline: 'Precision-Curated New & Pre-Owned Apple iPods',
      supportEmail: 'support@retropods.in',
      whatsappNumber: env.WHATSAPP_SUPPORT_NUMBER || '919999999999',
      warehouseCity: 'Delhi',
      warehouseAddress: 'New Delhi, India',
      codAdvanceInr: 499,
      fullPaymentDiscountInr: 200,
      shippingFeeInr: 99,
      announcementBanner:
        'Delhi NCR Launch: Flat ₹200 OFF on Full Online Payment • COD available with ₹499 advance • Dispatching from Delhi',
      announcementActive: true,
      delhiCheckoutEnabled: true,
      haryanaVisible: true,
      haryanaCheckoutEnabled: false,
      gstConfigured: false,
      gstProfessionalReviewed: false,
    },
  });

  // Strictly create ONLY ONE predefined admin account if none exists.
  // Never create demo products or fake inventory.
  const existingAdmin = await prisma.user.findFirst({
    where: { role: 'ADMIN' },
  });

  if (!existingAdmin) {
    const passwordHash = await bcrypt.hash(env.ADMIN_INITIAL_PASSWORD, 12);
    await prisma.user.create({
      data: {
        role: 'ADMIN',
        name: env.ADMIN_NAME,
        email: env.ADMIN_EMAIL.toLowerCase(),
        passwordHash,
        isEmailVerified: true,
      },
    });
    console.log(`Created predefined admin account (${env.ADMIN_EMAIL.toLowerCase()}).`);
  } else {
    console.log(`Predefined admin account already exists (${existingAdmin.email}); preserving current password.`);
  }

  const productCount = await prisma.product.count();
  console.log(`Database seed complete. Product catalog count: ${productCount} (intentionally empty).`);
}

main()
  .catch((err) => {
    console.error('Seed error:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
