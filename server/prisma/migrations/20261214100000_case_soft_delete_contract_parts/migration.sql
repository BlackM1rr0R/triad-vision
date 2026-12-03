-- Soft-deleted cases (SUPER_ADMIN) + the files of a multi-PDF Əmək müqaviləsi request.
ALTER TABLE `Case` ADD COLUMN `deletedAt` DATETIME(3) NULL, ADD COLUMN `deletedById` VARCHAR(40) NULL;
CREATE INDEX `Case_deletedAt_idx` ON `Case`(`deletedAt`);
ALTER TABLE `SignatureRequest` ADD COLUMN `parts` JSON NULL;
