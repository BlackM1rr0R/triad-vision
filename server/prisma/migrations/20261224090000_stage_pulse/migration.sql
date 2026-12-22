-- Short stage survey ("pulse"): 2 questions after contract signed / embassy docs accepted / appointment set
CREATE TABLE `StagePulse` (
    `id` VARCHAR(191) NOT NULL,
    `caseId` VARCHAR(191) NOT NULL,
    `clientId` VARCHAR(191) NOT NULL,
    `staffId` VARCHAR(191) NULL,
    `milestone` VARCHAR(30) NOT NULL,
    `score` INTEGER NULL,
    `comment` VARCHAR(1000) NULL,
    `sentAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `answeredAt` DATETIME(3) NULL,

    UNIQUE INDEX `StagePulse_caseId_milestone_key`(`caseId`, `milestone`),
    INDEX `StagePulse_clientId_sentAt_idx`(`clientId`, `sentAt`),
    INDEX `StagePulse_answeredAt_idx`(`answeredAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `StagePulse` ADD CONSTRAINT `StagePulse_caseId_fkey` FOREIGN KEY (`caseId`) REFERENCES `Case`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE `StagePulse` ADD CONSTRAINT `StagePulse_clientId_fkey` FOREIGN KEY (`clientId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
