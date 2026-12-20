-- International candidates (lib/countries): sign-up passport country.
ALTER TABLE `User` ADD COLUMN `homeCountry` VARCHAR(2) NULL;

-- Partner-firm portal (lib/partnerFirms): candidate decisions and interview slot proposals.
CREATE TABLE `PartnerCandidate` (
    `id` VARCHAR(191) NOT NULL,
    `partnerId` VARCHAR(40) NOT NULL,
    `caseId` VARCHAR(40) NOT NULL,
    `clientId` VARCHAR(40) NOT NULL,
    `source` VARCHAR(12) NOT NULL DEFAULT 'PROPOSED',
    `status` VARCHAR(12) NOT NULL DEFAULT 'NEW',
    `reason` TEXT NULL,
    `decidedAt` DATETIME(3) NULL,
    `decidedById` VARCHAR(40) NULL,
    `decidedByKind` VARCHAR(8) NULL,
    `proposedById` VARCHAR(40) NULL,
    `note` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `PartnerCandidate_partnerId_caseId_key`(`partnerId`, `caseId`),
    INDEX `PartnerCandidate_caseId_idx`(`caseId`),
    INDEX `PartnerCandidate_partnerId_status_idx`(`partnerId`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `PartnerInterview` (
    `id` VARCHAR(191) NOT NULL,
    `partnerId` VARCHAR(40) NOT NULL,
    `caseId` VARCHAR(40) NOT NULL,
    `clientId` VARCHAR(40) NOT NULL,
    `mode` VARCHAR(10) NOT NULL,
    `meetingUrl` VARCHAR(500) NULL,
    `location` VARCHAR(300) NULL,
    `minutes` INTEGER NOT NULL DEFAULT 45,
    `note` TEXT NULL,
    `slots` JSON NOT NULL,
    `status` VARCHAR(10) NOT NULL DEFAULT 'OPEN',
    `startsAt` DATETIME(3) NULL,
    `pickedAt` DATETIME(3) NULL,
    `createdById` VARCHAR(40) NULL,
    `createdByKind` VARCHAR(8) NOT NULL,
    `cancelReason` VARCHAR(500) NULL,
    `cancelledAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `PartnerInterview_partnerId_status_idx`(`partnerId`, `status`),
    INDEX `PartnerInterview_caseId_idx`(`caseId`),
    INDEX `PartnerInterview_clientId_status_idx`(`clientId`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
