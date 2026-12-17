-- CreateEnum
CREATE TYPE "AiRole" AS ENUM ('CONVERSATION', 'ROUTER', 'PLANNER', 'SUMMARISER', 'EMBEDDER');

-- CreateEnum
CREATE TYPE "Capability" AS ENUM ('TEXT', 'STREAMING', 'TOOL_CALLING', 'JSON_OUTPUT', 'VISION', 'AUDIO', 'WEB_GROUNDING');

-- CreateEnum
CREATE TYPE "AdapterKind" AS ENUM ('API', 'HANDOFF');

-- AlterTable
ALTER TABLE "Message" ADD COLUMN     "error" TEXT,
ADD COLUMN     "modelName" TEXT,
ADD COLUMN     "providerId" TEXT;

-- CreateTable
CREATE TABLE "Provider" (
    "id" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "adapter" TEXT NOT NULL,
    "kind" "AdapterKind" NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Provider_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AiModel" (
    "id" UUID NOT NULL,
    "providerId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "capabilities" "Capability"[],
    "contextTokens" INTEGER,
    "requestsPerMinute" INTEGER,
    "requestsPerDay" INTEGER,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "AiModel_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RoleAssignment" (
    "role" "AiRole" NOT NULL,
    "position" INTEGER NOT NULL,
    "modelId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RoleAssignment_pkey" PRIMARY KEY ("role","position")
);

-- CreateIndex
CREATE UNIQUE INDEX "AiModel_providerId_name_key" ON "AiModel"("providerId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "RoleAssignment_role_modelId_key" ON "RoleAssignment"("role", "modelId");

-- AddForeignKey
ALTER TABLE "AiModel" ADD CONSTRAINT "AiModel_providerId_fkey" FOREIGN KEY ("providerId") REFERENCES "Provider"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoleAssignment" ADD CONSTRAINT "RoleAssignment_modelId_fkey" FOREIGN KEY ("modelId") REFERENCES "AiModel"("id") ON DELETE CASCADE ON UPDATE CASCADE;
