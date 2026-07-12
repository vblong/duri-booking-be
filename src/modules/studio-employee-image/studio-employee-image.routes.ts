import express from "express";
import {
    allowAction,
    authenticateToken,
    authorizeRoles,
} from "../../../helper/authentication.js";
import {
    endpointBadRequest,
    endpointBoolean,
    endpointError,
} from "../../../helper/endpoint_helper.js";
import { normalizeImage, upload } from "../../../helper/fileUpload.js";
import { StudioEmployeeImageService } from "./studio-employee-image.service.js";
import { diManagerV2 } from "../../../main.js";
import { DiToken } from "../../../modules/core/service-token.js";
import { StudioEmployeeImage } from "./studio-employee-image.model.js";

export const studioEmployeeImageRoutes = express.Router();

// get by employeeid
studioEmployeeImageRoutes.get(
    `/store/:storeId/employee/:studioEmployeeId/images`,
    authenticateToken,
    authorizeRoles(["admin", "manager"]),
    allowAction(["store"], ["view"]),
    async (req, res) => {
        try {
            const { storeId, studioEmployeeId } = req.params;
            const entries = await StudioEmployeeImage.findAll({
                where: {
                    storeId,
                    studioEmployeeId,
                },
                raw: true,
            });
            return res.json(entries);
        } catch (err: any) {
            return endpointError(res, err);
        }
    },
);

// upload (admin, manager)
studioEmployeeImageRoutes.post(
    `/store/:storeId/employee/:studioEmployeeId/images`,
    authenticateToken,
    authorizeRoles(["admin", "manager"]),
    allowAction(["store"], ["view"]),
    upload.single("image"),
    normalizeImage,
    async (req: any, res) => {
        try {
            const { storeId, studioEmployeeId } = req.params;
            if (!req?.file?.filename)
                return endpointBadRequest(res, "Common.Error.FileNotProvided");
            const studioEmployeeImageService: StudioEmployeeImageService =
                diManagerV2.get(DiToken.StudioEmployeeImage);
            const entry = await studioEmployeeImageService.create(
                studioEmployeeId,
                req.file.filename,
                storeId,
                req.user.id,
            );
            return res.json(entry);
        } catch (err: any) {
            return endpointError(res, err);
        }
    },
);

// delete (admin, manager),
studioEmployeeImageRoutes.delete(
    `/store/:storeId/employee/:studioEmployeeId/images/:imageId`,
    authenticateToken,
    authorizeRoles(["admin", "manager"]),
    allowAction(["store"], ["view"]),
    async (req: any, res) => {
        try {
            const studioEmployeeImageService: StudioEmployeeImageService =
                diManagerV2.get(DiToken.StudioEmployeeImage);
            const result = await studioEmployeeImageService.delete(
                req.params.imageId,
            );
            return endpointBoolean(res, result);
        } catch (err: any) {
            return endpointError(res, err);
        }
    },
);
