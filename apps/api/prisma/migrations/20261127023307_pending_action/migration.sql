-- AlterTable
ALTER TABLE "User" ADD COLUMN     "pendingAction" TEXT,
ADD COLUMN     "pendingTxId" TEXT,
ADD COLUMN     "pendingUntil" TIMESTAMP(3);
