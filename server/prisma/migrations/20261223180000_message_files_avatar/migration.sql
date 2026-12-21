-- Files in the case chat (lib/messagingPlus/files): photos / documents sent with a message, private storage.
-- Optional client profile photo (lib/avatar).

-- AlterTable
ALTER TABLE `User` ADD COLUMN `avatarKey` VARCHAR(80) NULL,
    ADD COLUMN `avatarUpdatedAt` DATETIME(3) NULL;

-- CreateTable
CREATE TABLE `CaseMessageFile` (
    `id` VARCHAR(191) NOT NULL,
    `caseId` VARCHAR(191) NOT NULL,
    `messageId` VARCHAR(191) NULL,
    `uploaderId` VARCHAR(191) NULL,
    `position` INTEGER NOT NULL DEFAULT 0,
    `name` VARCHAR(200) NOT NULL,
    `storedName` VARCHAR(120) NOT NULL,
    `mimeType` VARCHAR(100) NOT NULL,
    `size` INTEGER NOT NULL,
    `hasThumb` BOOLEAN NOT NULL DEFAULT false,
    `width` INTEGER NULL,
    `height` INTEGER NULL,
    `purgedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `CaseMessageFile_caseId_idx`(`caseId`),
    INDEX `CaseMessageFile_messageId_createdAt_idx`(`messageId`, `createdAt`),
    INDEX `CaseMessageFile_uploaderId_idx`(`uploaderId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `CaseMessageFile` ADD CONSTRAINT `CaseMessageFile_caseId_fkey` FOREIGN KEY (`caseId`) REFERENCES `Case`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CaseMessageFile` ADD CONSTRAINT `CaseMessageFile_messageId_fkey` FOREIGN KEY (`messageId`) REFERENCES `CaseMessage`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CaseMessageFile` ADD CONSTRAINT `CaseMessageFile_uploaderId_fkey` FOREIGN KEY (`uploaderId`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

