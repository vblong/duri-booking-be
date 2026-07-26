import { Constants } from "../../../consts.js";
import { pool } from "../../../db/db.js";
import { User } from "../../../db/model_registry.js";
import bcrypt from "bcrypt";
import { diManager, diManagerV2 } from "../../../main.js";
import { DiToken } from "../../../modules/core/service-token.js";
import { UserRoleService } from "../user-role/user-role.service.js";
import { UserTokenService } from "../user-token/user-token.service.js";
import { TokenType } from "../user-token/user-token.model.js";
import { MailSenderService } from "../../../modules/mail-sender/mail-sender.service.js";
import { LANGUAGE } from "../../enums/language.enum.js";

export class AuthService {
    async register(
        name: string,
        email: string,
        password: string,
        language: string = LANGUAGE.GERMAN,
    ) {
        try {
            // const AVAILABLE_ROLES = ["admin", "customer", "employee", "manager"];// deprecated (user-role table is used instead)
            await this.validateEmail(email);
            this.validatePasswordStrength(password);

            const hashedPassword = password ? await bcrypt.hash(password, 10) : null;
            await pool.execute(
                "INSERT INTO user (id, name, email, password, role, createdAt, updatedAt, language) VALUES (UUID(), ?, ?, ?, ?, NOW(), NOW(), ?)",
                [name, email, hashedPassword, "customer", language],
            );

            //  Check if it success
            const userServiceModel = diManager.get(DiToken.USER).getModel();
            const user = await userServiceModel.findOne({ where: { email } });
            if (!user) throw new Error("Common.Error.AccountRegistrationFailed");

            // Assign initial role
            const userRoleService: UserRoleService = diManagerV2.get(
                DiToken.USER_ROLE,
            );
            await userRoleService.assignInitialRole(user.id, "null");

            // Create email verification token
            const userTokenService: UserTokenService = diManagerV2.get(
                DiToken.USER_TOKEN,
            );
            const emailVerificationToken = await userTokenService.create(
                user.id,
                TokenType.EMAIL_VERIFICATION,
                604800000, // 7 days
                "{}",
            );
            const emailVerificationUrl = `${process.env.CLIENT_URL
                }/verify-email?token=${encodeURIComponent(
                    emailVerificationToken,
                )}&email=${encodeURIComponent(user.email)}`;

            const mailSenderService: MailSenderService = diManagerV2.get(
                DiToken.MAIL_SENDER,
            );
            mailSenderService.sendEmailVerificationEmail(
                [user.email],
                emailVerificationUrl,
                name,
                language,
            );

            return user;
        } catch (err: any) {
            throw new Error(err?.message ?? err);
        }
    }

    async validateEmail(email: string) {
        try {
            const user = await (User as any).findOne({
                where: { email },
            });
            if (user) throw new Error("Common.Error.EmailExisted");
            return false;
        } catch (err: any) {
            throw new Error(err?.message ?? err);
        }
    }

    validatePasswordStrength(password: string) {
        if (password.length < Constants.PASSWORD_LENGTH)
            throw new Error("Common.Error.PasswordTooShort");
        return null;
    }
}
