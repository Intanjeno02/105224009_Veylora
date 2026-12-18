-- CreateEnum
CREATE TYPE "Role" AS ENUM ('USER', 'AUDITOR');

-- AlterTable
ALTER TABLE "User" ADD COLUMN "role" "Role" NOT NULL DEFAULT 'USER';
