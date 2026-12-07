-- "Cod 95 müraciəti" after the visa (lib/code95): one application per case.
CREATE TABLE `Code95Application` (
    `id` VARCHAR(191) NOT NULL,
    `caseId` VARCHAR(191) NOT NULL,
    `status` ENUM('REQUESTED', 'PAYMENT_DUE', 'PAID', 'SCHEDULED', 'COMPLETED', 'CANCELLED') NOT NULL DEFAULT 'REQUESTED',
    `requestedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `requestedById` VARCHAR(40) NULL,
    `amountCents` INTEGER NULL,
    `currency` VARCHAR(3) NULL,
    `paymentId` VARCHAR(40) NULL,
    `paidAt` DATETIME(3) NULL,
    `paidById` VARCHAR(40) NULL,
    `appointmentAt` DATETIME(3) NULL,
    `appointmentPlace` VARCHAR(300) NULL,
    `appointmentNote` TEXT NULL,
    `scheduledAt` DATETIME(3) NULL,
    `completedAt` DATETIME(3) NULL,
    `certificateDocumentId` VARCHAR(40) NULL,
    `cancelledAt` DATETIME(3) NULL,
    `cancelReason` VARCHAR(500) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Code95Application_caseId_key`(`caseId`),
    INDEX `Code95Application_status_appointmentAt_idx`(`status`, `appointmentAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `Code95Application` ADD CONSTRAINT `Code95Application_caseId_fkey` FOREIGN KEY (`caseId`) REFERENCES `Case`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- Truck driver documents (optional) for open cases of the LKW category (lib/code95/truck.ts TRUCK_DRIVER_REQUIREMENTS;
-- new cases get them in createRequirements).
INSERT INTO `DocumentRequirement` (`id`, `key`, `caseId`, `stage`, `title`, `description`, `required`, `sortOrder`, `createdAt`)
SELECT REPLACE(UUID(), '-', ''), d.`k`, c.`id`, 'INITIAL', d.`title`, JSON_OBJECT('az', 'İstəyə görə: varsa yükləyin.', 'de', 'Optional: bitte hochladen, falls vorhanden.', 'en', 'Optional: upload it if you have one.', 'ru', 'По желанию: загрузите, если есть.'), false, d.`sortOrder`, CURRENT_TIMESTAMP(3)
  FROM `Case` c
  JOIN `VisaCategory` v ON v.`id` = c.`visaCategoryId`
  JOIN (
    SELECT 'DRIVER_CARD' AS `k`, 900 AS `sortOrder`, JSON_OBJECT('az', 'Taxo kartı (Fahrerkarte)', 'de', 'Fahrerkarte (Tachograph)', 'en', 'Driver card (tachograph)', 'ru', 'Карта водителя (тахограф)') AS `title`
    UNION ALL SELECT 'CODE95', 901, JSON_OBJECT('az', 'Cod 95 (Fahrerqualifizierung / Schlüsselzahl 95)', 'de', 'Code 95 (Fahrerqualifizierung / Schlüsselzahl 95)', 'en', 'Code 95 (driver qualification / key number 95)', 'ru', 'Код 95 (квалификация водителя / Schlüsselzahl 95)')
    UNION ALL SELECT 'ADR', 902, JSON_OBJECT('az', 'ADR sertifikatı (ADR-Schein)', 'de', 'ADR-Schein (Gefahrgut)', 'en', 'ADR certificate (dangerous goods)', 'ru', 'Свидетельство ДОПОГ (ADR)')
  ) d
 WHERE v.`slug` IN ('lkw-fahrer', 'lkw', 'truck-drivers', 'berufskraftfahrer')
   AND c.`status` NOT IN ('REJECTED', 'CANCELLED')
   AND NOT EXISTS (SELECT 1 FROM `DocumentRequirement` r WHERE r.`caseId` = c.`id` AND r.`key` = d.`k`);
