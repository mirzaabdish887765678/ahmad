import "dotenv/config";
import { PrismaClient, PenaltyUnit, Role } from "@prisma/client";
import { hashPassword } from "better-auth/crypto";
import { z } from "zod";

const prisma = new PrismaClient();

const seedAdminSchema = z.object({
  name: z.string().trim().min(1, "SEED_ADMIN_NAME cannot be empty."),
  email: z.string().trim().toLowerCase().email("SEED_ADMIN_EMAIL must be valid."),
  password: z
    .string()
    .min(8, "SEED_ADMIN_PASSWORD must be at least 8 characters.")
    .max(128, "SEED_ADMIN_PASSWORD must be at most 128 characters."),
});

async function seedSystemSettings() {
  const settings = await prisma.systemSettings.upsert({
    where: { id: "default" },
    update: {},
    create: {
      id: "default",
      defaultLatePenalty: 100,
      defaultMissedPenalty: 300,
      defaultGraceMinutes: 15,
      lateWindowHours: 24,
      penaltyUnit: PenaltyUnit.Points,
      autoPenaltyEnabled: true,
    },
  });

  console.log("Default SystemSettings ensured:", settings.id);
}

async function seedInitialAdmin() {
  const rawEmail = process.env.SEED_ADMIN_EMAIL;
  const rawPassword = process.env.SEED_ADMIN_PASSWORD;
  const rawName = process.env.SEED_ADMIN_NAME || "TaskPulse Admin";

  if (!rawEmail || !rawPassword) {
    console.log(
      "SEED_ADMIN_EMAIL or SEED_ADMIN_PASSWORD not set; skipping initial admin seed."
    );
    return;
  }

  const parsed = seedAdminSchema.safeParse({
    name: rawName,
    email: rawEmail,
    password: rawPassword,
  });

  if (!parsed.success) {
    const messages = parsed.error.issues.map((issue) => issue.message).join(" ");
    throw new Error(`Invalid seed admin configuration: ${messages}`);
  }

  const { name, email, password } = parsed.data;

  const existing = await prisma.user.findUnique({
    where: { email },
    include: {
      accounts: {
        where: { providerId: "credential" },
      },
    },
  });

  if (existing) {
    if (existing.role !== Role.ADMIN || !existing.isActive) {
      await prisma.user.update({
        where: { id: existing.id },
        data: {
          role: Role.ADMIN,
          isActive: true,
        },
      });
    }

    if (existing.accounts.length === 0) {
      const passwordHash = await hashPassword(password);
      await prisma.account.create({
        data: {
          userId: existing.id,
          providerId: "credential",
          accountId: existing.id,
          password: passwordHash,
        },
      });
    }

    console.log("Initial admin already exists:", email);
    return;
  }

  const passwordHash = await hashPassword(password);

  await prisma.$transaction(async (tx) => {
    const createdUser = await tx.user.create({
      data: {
        name,
        email,
        emailVerified: true,
        role: Role.ADMIN,
        isActive: true,
      },
    });

    await tx.account.create({
      data: {
        userId: createdUser.id,
        providerId: "credential",
        accountId: createdUser.id,
        password: passwordHash,
      },
    });
  });

  console.log("Initial admin created:", email);
}

async function main() {
  await seedSystemSettings();
  await seedInitialAdmin();
}

main()
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
