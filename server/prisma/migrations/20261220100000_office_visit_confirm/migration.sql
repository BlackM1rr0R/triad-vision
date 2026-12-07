-- Payment office visits wait for staff confirmation ("Gözləyir" until confirmedAt is set).
ALTER TABLE `Booking` ADD COLUMN `confirmedAt` DATETIME(3) NULL;
