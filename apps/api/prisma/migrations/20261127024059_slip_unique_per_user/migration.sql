/*
  Warnings:

  - A unique constraint covering the columns `[userId,transRef]` on the table `Slip` will be added. If there are existing duplicate values, this will fail.

*/
-- DropIndex
DROP INDEX "Slip_transRef_key";

-- CreateIndex
CREATE UNIQUE INDEX "Slip_userId_transRef_key" ON "Slip"("userId", "transRef");
