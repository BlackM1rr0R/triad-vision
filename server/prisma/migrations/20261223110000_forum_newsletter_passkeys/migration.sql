-- Client community forum "İcma" (lib/forum), monthly newsletter with double opt-in (lib/newsletter), passkeys (WebAuthn,
-- lib/passkeys) + how a session was signed in. Plain user ids (erased in lib/userDeletion), like rate alerts.

-- AlterTable
ALTER TABLE `Session` ADD COLUMN `authMethod` VARCHAR(16) NULL;

-- CreateTable
CREATE TABLE `PasskeyCredential` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(40) NOT NULL,
    `credentialId` VARCHAR(512) NOT NULL,
    `publicKey` BLOB NOT NULL,
    `counter` BIGINT NOT NULL DEFAULT 0,
    `transports` JSON NULL,
    `deviceType` VARCHAR(20) NOT NULL,
    `backedUp` BOOLEAN NOT NULL DEFAULT false,
    `aaguid` VARCHAR(40) NULL,
    `name` VARCHAR(80) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `lastUsedAt` DATETIME(3) NULL,

    UNIQUE INDEX `PasskeyCredential_credentialId_key`(`credentialId`),
    INDEX `PasskeyCredential_userId_idx`(`userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ForumThread` (
    `id` VARCHAR(191) NOT NULL,
    `category` VARCHAR(20) NOT NULL,
    `city` VARCHAR(80) NULL,
    `title` VARCHAR(160) NOT NULL,
    `authorId` VARCHAR(40) NOT NULL,
    `asStaff` BOOLEAN NOT NULL DEFAULT false,
    `pinned` BOOLEAN NOT NULL DEFAULT false,
    `announcement` BOOLEAN NOT NULL DEFAULT false,
    `locked` BOOLEAN NOT NULL DEFAULT false,
    `hiddenAt` DATETIME(3) NULL,
    `hiddenById` VARCHAR(40) NULL,
    `bestPostId` VARCHAR(40) NULL,
    `replyCount` INTEGER NOT NULL DEFAULT 0,
    `lastPostAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `ForumThread_category_city_lastPostAt_idx`(`category`, `city`, `lastPostAt`),
    INDEX `ForumThread_authorId_idx`(`authorId`),
    INDEX `ForumThread_pinned_lastPostAt_idx`(`pinned`, `lastPostAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ForumPost` (
    `id` VARCHAR(191) NOT NULL,
    `threadId` VARCHAR(191) NOT NULL,
    `authorId` VARCHAR(40) NOT NULL,
    `asStaff` BOOLEAN NOT NULL DEFAULT false,
    `isFirst` BOOLEAN NOT NULL DEFAULT false,
    `body` TEXT NOT NULL,
    `likeCount` INTEGER NOT NULL DEFAULT 0,
    `hiddenAt` DATETIME(3) NULL,
    `hiddenById` VARCHAR(40) NULL,
    `hiddenReason` VARCHAR(200) NULL,
    `editedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ForumPost_threadId_createdAt_idx`(`threadId`, `createdAt`),
    INDEX `ForumPost_authorId_createdAt_idx`(`authorId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ForumLike` (
    `id` VARCHAR(191) NOT NULL,
    `postId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(40) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ForumLike_userId_idx`(`userId`),
    UNIQUE INDEX `ForumLike_postId_userId_key`(`postId`, `userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ForumReport` (
    `id` VARCHAR(191) NOT NULL,
    `postId` VARCHAR(191) NOT NULL,
    `reporterId` VARCHAR(40) NOT NULL,
    `reason` VARCHAR(20) NOT NULL,
    `note` VARCHAR(500) NULL,
    `status` VARCHAR(12) NOT NULL DEFAULT 'OPEN',
    `resolvedById` VARCHAR(40) NULL,
    `resolvedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ForumReport_status_createdAt_idx`(`status`, `createdAt`),
    UNIQUE INDEX `ForumReport_postId_reporterId_key`(`postId`, `reporterId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ForumMember` (
    `userId` VARCHAR(40) NOT NULL,
    `notifyReplies` BOOLEAN NOT NULL DEFAULT true,
    `bannedAt` DATETIME(3) NULL,
    `bannedUntil` DATETIME(3) NULL,
    `banReason` VARCHAR(300) NULL,
    `bannedById` VARCHAR(40) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`userId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `NewsletterSubscriber` (
    `id` VARCHAR(191) NOT NULL,
    `email` VARCHAR(190) NOT NULL,
    `userId` VARCHAR(40) NULL,
    `locale` VARCHAR(8) NOT NULL DEFAULT 'az',
    `source` VARCHAR(20) NOT NULL,
    `consentVersion` VARCHAR(20) NULL,
    `confirmedAt` DATETIME(3) NULL,
    `unsubscribedAt` DATETIME(3) NULL,
    `lastSentAt` DATETIME(3) NULL,
    `visitorId` VARCHAR(40) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `NewsletterSubscriber_email_key`(`email`),
    INDEX `NewsletterSubscriber_userId_idx`(`userId`),
    INDEX `NewsletterSubscriber_confirmedAt_unsubscribedAt_idx`(`confirmedAt`, `unsubscribedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `NewsletterIssue` (
    `id` VARCHAR(191) NOT NULL,
    `month` VARCHAR(7) NOT NULL,
    `status` VARCHAR(12) NOT NULL DEFAULT 'DRAFT',
    `subject` JSON NOT NULL,
    `intro` JSON NOT NULL,
    `items` JSON NOT NULL,
    `autoDrafted` BOOLEAN NOT NULL DEFAULT false,
    `createdById` VARCHAR(40) NULL,
    `approvedById` VARCHAR(40) NULL,
    `approvedAt` DATETIME(3) NULL,
    `scheduledAt` DATETIME(3) NULL,
    `startedAt` DATETIME(3) NULL,
    `sentAt` DATETIME(3) NULL,
    `recipientCount` INTEGER NOT NULL DEFAULT 0,
    `sentCount` INTEGER NOT NULL DEFAULT 0,
    `failedCount` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `NewsletterIssue_month_idx`(`month`),
    INDEX `NewsletterIssue_status_scheduledAt_idx`(`status`, `scheduledAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `NewsletterDelivery` (
    `id` VARCHAR(191) NOT NULL,
    `issueId` VARCHAR(191) NOT NULL,
    `subscriberId` VARCHAR(40) NOT NULL,
    `status` VARCHAR(12) NOT NULL DEFAULT 'QUEUED',
    `attempts` INTEGER NOT NULL DEFAULT 0,
    `error` VARCHAR(500) NULL,
    `sentAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `NewsletterDelivery_issueId_status_idx`(`issueId`, `status`),
    INDEX `NewsletterDelivery_subscriberId_idx`(`subscriberId`),
    UNIQUE INDEX `NewsletterDelivery_issueId_subscriberId_key`(`issueId`, `subscriberId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `ForumPost` ADD CONSTRAINT `ForumPost_threadId_fkey` FOREIGN KEY (`threadId`) REFERENCES `ForumThread`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ForumLike` ADD CONSTRAINT `ForumLike_postId_fkey` FOREIGN KEY (`postId`) REFERENCES `ForumPost`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ForumReport` ADD CONSTRAINT `ForumReport_postId_fkey` FOREIGN KEY (`postId`) REFERENCES `ForumPost`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `NewsletterDelivery` ADD CONSTRAINT `NewsletterDelivery_issueId_fkey` FOREIGN KEY (`issueId`) REFERENCES `NewsletterIssue`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

