-- Automatic greetings opt-out (lib/greetings)
ALTER TABLE `User` ADD COLUMN `greetingsOptIn` BOOLEAN NOT NULL DEFAULT true;

-- Live chat: read receipts, transcript saved to the client
ALTER TABLE `LiveChat` ADD COLUMN `visitorReadAt` DATETIME(3) NULL,
    ADD COLUMN `staffReadAt` DATETIME(3) NULL,
    ADD COLUMN `transcriptSavedAt` DATETIME(3) NULL;

-- Self-study progress (interview simulator, German course, life guide)
CREATE TABLE `LearnerProgress` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(40) NOT NULL,
    `area` VARCHAR(20) NOT NULL,
    `itemId` VARCHAR(60) NOT NULL,
    `completedAt` DATETIME(3) NULL,
    `score` INTEGER NULL,
    `max` INTEGER NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `LearnerProgress_userId_area_itemId_key`(`userId`, `area`, `itemId`),
    INDEX `LearnerProgress_userId_area_idx`(`userId`, `area`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
