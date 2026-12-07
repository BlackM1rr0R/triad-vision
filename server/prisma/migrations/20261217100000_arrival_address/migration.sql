-- Arrival plan: staff-entered German address for the client; date-only arrival.
ALTER TABLE `ArrivalPlan` ADD COLUMN `housingAddress` JSON NULL,
    ADD COLUMN `housingAddressAt` DATETIME(3) NULL,
    ADD COLUMN `arrivalHasTime` BOOLEAN NOT NULL DEFAULT true;
