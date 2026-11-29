/*
  Warnings:

  - You are about to drop the `RouteReference` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropForeignKey
ALTER TABLE "RouteReference" DROP CONSTRAINT "RouteReference_routeId_fkey";

-- DropForeignKey
ALTER TABLE "RouteReference" DROP CONSTRAINT "RouteReference_userId_fkey";

-- DropIndex
DROP INDEX "Route_category_likeCount_idx";

-- AlterTable
ALTER TABLE "Resource" ADD COLUMN     "nodeId" TEXT;

-- AlterTable
ALTER TABLE "Route" ALTER COLUMN "category" SET DEFAULT 'other';

-- DropTable
DROP TABLE "RouteReference";

-- CreateIndex
CREATE INDEX "Resource_nodeId_orderIndex_idx" ON "Resource"("nodeId", "orderIndex");

-- CreateIndex
CREATE INDEX "Route_likeCount_idx" ON "Route"("likeCount");

-- AddForeignKey
ALTER TABLE "Resource" ADD CONSTRAINT "Resource_nodeId_fkey" FOREIGN KEY ("nodeId") REFERENCES "RouteNode"("id") ON DELETE CASCADE ON UPDATE CASCADE;
