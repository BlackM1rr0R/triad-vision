-- Partner cabinet: the contract of a referral client signed by hand on paper, uploaded by the partner (staff can reject it)
ALTER TABLE `SignatureSigner` ADD COLUMN `signedVia` VARCHAR(8) NULL,
    ADD COLUMN `paperDocumentId` VARCHAR(40) NULL,
    ADD COLUMN `paperUploadedById` VARCHAR(40) NULL,
    ADD COLUMN `paperUploadedAt` DATETIME(3) NULL;

ALTER TABLE `SignatureEvent` MODIFY `type` ENUM('CREATED', 'SENT', 'VIEWED', 'OTP_SENT', 'OTP_VERIFIED', 'SIGNED', 'DECLINED', 'REMINDED', 'COMPLETED', 'CANCELLED', 'EXPIRED', 'DOWNLOADED', 'PAPER_UPLOADED', 'PAPER_REJECTED') NOT NULL;
