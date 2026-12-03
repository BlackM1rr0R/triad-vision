-- Separate the referrer (Baku person who brings the client, ReferralPartner.isReferrer) from the German partner firm.
-- Case.partnerId = firm only (Drive "Partnyor"); Case.referrerId = referrer. User.ownerPartnerId stays the referrer owner.
ALTER TABLE `Case` ADD COLUMN `referrerId` VARCHAR(191) NULL;
CREATE INDEX `Case_referrerId_idx` ON `Case`(`referrerId`);
ALTER TABLE `Case` ADD CONSTRAINT `Case_referrerId_fkey` FOREIGN KEY (`referrerId`) REFERENCES `ReferralPartner`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- Backfill (lib/partners/caseLink.ts backfillLinks mirrors it): cases linked to a referrer move partnerId → referrerId.
UPDATE `Case` c JOIN `ReferralPartner` p ON p.`id` = c.`partnerId`
   SET c.`referrerId` = c.`partnerId`, c.`partnerId` = NULL
 WHERE p.`isReferrer` = 1;

-- Cases without a referrer whose client is owned by a referrer: the referrer link follows the owner.
UPDATE `Case` c JOIN `User` u ON u.`id` = c.`clientId` JOIN `ReferralPartner` p ON p.`id` = u.`ownerPartnerId`
   SET c.`referrerId` = u.`ownerPartnerId`
 WHERE c.`referrerId` IS NULL AND p.`isReferrer` = 1;
