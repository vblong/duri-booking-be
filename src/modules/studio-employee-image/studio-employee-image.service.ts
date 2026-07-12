import { deleteFile } from "../../../helper/fileUpload.js";
import { ErrorEnum, newError } from "../errors/error.enum.js";
import { StudioEmployeeImage } from "./studio-employee-image.model.js";

export class StudioEmployeeImageService {
    async create(
        studioEmployeeId: string,
        filename: string,
        storeId: string,
        createdBy: string,
    ) {
        try {
            const entry = await StudioEmployeeImage.create({
                image: filename,
                studioEmployeeId,
                createdBy,
                storeId,
            });
            return entry;
        } catch (err: any) {
            throw new Error(err);
        }
    }

    async delete(id: number) {
        try {
            const entry: StudioEmployeeImage | null =
                await StudioEmployeeImage.findByPk(id);
            if (!entry) throw newError(ErrorEnum.NotFound);
            await deleteFile(entry.image);
            await entry.destroy();
            return true;
        } catch (err: any) {
            throw new Error(err);
        }
    }
}
