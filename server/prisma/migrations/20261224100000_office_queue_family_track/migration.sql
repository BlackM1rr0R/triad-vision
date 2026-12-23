-- Walk-in queue (QR /visit) and family tracking links (/track/:token)
CREATE TABLE `WalkInTicket` (
    `id` VARCHAR(191) NOT NULL,
    `dayKey` VARCHAR(10) NOT NULL,
    `number` INTEGER NOT NULL,
    `firstName` VARCHAR(60) NOT NULL,
    `phone` VARCHAR(30) NOT NULL,
    `userId` VARCHAR(191) NULL,
    `tokenHash` VARCHAR(64) NOT NULL,
    `status` VARCHAR(12) NOT NULL DEFAULT 'WAITING',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `calledAt` DATETIME(3) NULL,
    `doneAt` DATETIME(3) NULL,
    `handledById` VARCHAR(191) NULL,

    UNIQUE INDEX `WalkInTicket_tokenHash_key`(`tokenHash`),
    UNIQUE INDEX `WalkInTicket_dayKey_number_key`(`dayKey`, `number`),
    INDEX `WalkInTicket_dayKey_status_idx`(`dayKey`, `status`),
    INDEX `WalkInTicket_phone_dayKey_idx`(`phone`, `dayKey`),
    INDEX `WalkInTicket_createdAt_idx`(`createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `FamilyTrackLink` (
    `id` VARCHAR(191) NOT NULL,
    `caseId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `label` VARCHAR(60) NOT NULL,
    `tokenHash` VARCHAR(64) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `expiresAt` DATETIME(3) NOT NULL,
    `revokedAt` DATETIME(3) NULL,
    `lastViewedAt` DATETIME(3) NULL,

    UNIQUE INDEX `FamilyTrackLink_tokenHash_key`(`tokenHash`),
    INDEX `FamilyTrackLink_caseId_idx`(`caseId`),
    INDEX `FamilyTrackLink_userId_idx`(`userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `WalkInTicket` ADD CONSTRAINT `WalkInTicket_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `WalkInTicket` ADD CONSTRAINT `WalkInTicket_handledById_fkey` FOREIGN KEY (`handledById`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `FamilyTrackLink` ADD CONSTRAINT `FamilyTrackLink_caseId_fkey` FOREIGN KEY (`caseId`) REFERENCES `Case`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `FamilyTrackLink` ADD CONSTRAINT `FamilyTrackLink_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
