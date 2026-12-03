-- "Siyahıda göstər" off: a user hides a mailbox from their own mail switcher (nothing is deleted).
CREATE TABLE `MailAccountHide` (
    `id` VARCHAR(191) NOT NULL,
    `accountId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `MailAccountHide_userId_idx`(`userId`),
    UNIQUE INDEX `MailAccountHide_accountId_userId_key`(`accountId`, `userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `MailAccountHide` ADD CONSTRAINT `MailAccountHide_accountId_fkey` FOREIGN KEY (`accountId`) REFERENCES `MailAccount`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `MailAccountHide` ADD CONSTRAINT `MailAccountHide_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- "Spam deyil": senders marked as not spam in a mailbox (new mail from them is not left in Junk).
CREATE TABLE `MailTrustedSender` (
    `id` VARCHAR(191) NOT NULL,
    `accountId` VARCHAR(191) NOT NULL,
    `address` VARCHAR(190) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `MailTrustedSender_accountId_address_key`(`accountId`, `address`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `MailTrustedSender` ADD CONSTRAINT `MailTrustedSender_accountId_fkey` FOREIGN KEY (`accountId`) REFERENCES `MailAccount`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
