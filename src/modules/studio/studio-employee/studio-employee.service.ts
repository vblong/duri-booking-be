import bcrypt from "bcrypt";
import { Op } from "sequelize";
import { User } from "../../../../db/model_registry.js";
import { Constants } from "../../../../consts.js";
import { isStringError } from "../../../../helper/endpoint_validator.js";
import { diManager, diManagerV2 } from "../../../../main.js";
import { MailSenderService } from "../../../../modules/mail-sender/mail-sender.service.js";
import {
  DiToken,
  SERVICE_TOKEN,
} from "../../../../modules/core/service-token.js";
import { EventBusService } from "../../events/event-bus.service.js";
import { EventTypes } from "../../events/event-types.js";
import { TokenType } from "../../user-token/user-token.model.js";
import { UserRoleService } from "../../user-role/user-role.service.js";
import { UserTokenService } from "../../user-token/user-token.service.js";
import { StudioEmployee, StudioEmployeeRole } from "./studio-employee.model.js";
import { Studio } from "../studio_model.js";
import { ErrorEnum, newError } from "../../errors/error.enum.js";

export interface StudioEmployeeActor {
  id: string;
}

export interface UpdateStudioEmployeeInput {
  studioId: string;
  employeeId: string;
  role: string;
  actorId: string;
  alias?: string | null;
  description?: string | null;
}

interface InvitationMetadata {
  studioId: string;
  inviter: string;
  assignAllServices?: boolean;
  assignAllWorkingTimes?: boolean;
  alias?: string;
  description?: string;
}

export class StudioEmployeeService {
  async getOwnerOfStore(studioId: string) {
    try {
      const ownerRelationship = await StudioEmployee.findOne({
        where: {
          studioId,
          role: StudioEmployeeRole.OWNER,
        },
        raw: true,
      });
      if (!ownerRelationship) throw new Error("Owner not found");

      const userService = diManager.get(SERVICE_TOKEN.USER);
      const ownerUser = await userService.getUserById(
        ownerRelationship.employeeId,
      );

      return {
        ...ownerUser,
        relationship: ownerRelationship,
      };
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async getOwnerEmail(studioId: string): Promise<string | null> {
    try {
      const owner = await this.getOwnerOfStore(studioId);
      if (owner) {
        const userService = diManager.get(SERVICE_TOKEN.USER);
        const ownerUser = await userService.getUserById(owner.employeeId);
        if (ownerUser?.emailVerified) return ownerUser?.email;
      }
      return null;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async getById(id: string) {
    try {
      return await StudioEmployee.findByPk(id);
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async getByStudioEmployee(studioId: string, employeeId: string) {
    try {
      return await StudioEmployee.findOne({
        where: {
          employeeId: employeeId,
          studioId: studioId,
        },
      });
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async getByEmployeeId(employeeId: string) {
    try {
      return await StudioEmployee.findAll({
        where: { employeeId: employeeId },
      });
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async getByStudioId(studioId: string) {
    try {
      const relationships = await StudioEmployee.findAll({
        where: { studioId: studioId },
      });
      const employeeIds = relationships.map((se) => se.employeeId);
      const employees: any[] = await (User as any).findAll({
        where: {
          id: {
            [Op.in]: employeeIds,
          },
        },
      });
      return employees.map((e) => {
        const re = relationships.find((r) => r.employeeId === e.id);
        return {
          ...e.get({ plain: true }),
          relationShip: re?.get({ plain: true }) ?? {},
        };
      });
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async canManageStudio(employeeId: string, studioId: string) {
    try {
      const relationships = await StudioEmployee.findAll({
        where: {
          studioId: studioId,
          employeeId: employeeId,
        },
      });
      const relationship = relationships[0];
      if (relationship) {
        return [StudioEmployeeRole.OWNER, StudioEmployeeRole.MANAGER].includes(
          relationship.role,
        );
      }
      return false;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async isEmployeeInStudio(employeeId: string, studioId: string) {
    try {
      const relationships = await StudioEmployee.findAll({
        where: {
          studioId: studioId,
          employeeId: employeeId,
        },
      });
      return relationships.length;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async insertEmployee(
    employeeId: string,
    studioId: string,
    alias?: string | null,
    description?: string | null,
  ) {
    try {
      if (await this.isEmployeeInStudio(employeeId, studioId))
        throw new Error("Already assigned");

      return await StudioEmployee.create({
        employeeId: employeeId,
        studioId: studioId,
        alias: alias ?? null,
        description: description ?? null,
      });
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async insertPlaceholderEmployee(
    actor: StudioEmployeeActor,
    studioId: string,
    name: string,
    email: string | null,
    alias: string,
    description: string,
    assignAllWorkingTimes: boolean,
    assignAllServices: boolean,
  ) {
    try {
      const error =
        isStringError(studioId, "studioId") ||
        isStringError(actor.id, "actor.id");
      if (error) throw new Error(String(error));

      const studioService = diManagerV2.get(DiToken.STUDIO);
      const studio = await studioService.getById(studioId);
      if (!studio) throw new Error("Couldn't find studio");

      const actorId = actor.id;
      const userService = diManager.get(SERVICE_TOKEN.USER);
      const userModel = userService.getModel();
      let user;
      let userEmailExisted = false;
      // If email is provided, check if employee is already assigned
      if (email) {
        user = await userModel.findOne({
          where: { email },
        });
      }

      // User existed, check if the user is already assigned to the studio
      if (user) {
        if (await this.isEmployeeInStudio(user.id, studioId)) {
          throw new Error(
            "A team member with the provided email is already assigned",
          );
        }
        userEmailExisted = true;
      } else {
        user = await userModel.create({ name });
        const userRoleService: UserRoleService = diManagerV2.get(
          DiToken.USER_ROLE,
        );
        await userRoleService.assignByLevel(
          user.id,
          Constants.ROLE_MANAGER_LEVEL,
          actor.id,
        );
        await userRoleService.assignByLevel(
          user.id,
          Constants.ROLE_CUSTOMER_LEVEL,
          actor.id,
        );
      }

      // Send invitation email
      if (email) {
        const actorFull = await userModel.findByPk(actor.id);
        const userTokenService: UserTokenService = diManagerV2.get(
          DiToken.USER_TOKEN,
        );
        const token = await userTokenService.create(
          user.id,
          TokenType.STUDIO_MEMBER_INVITATION,
          Constants.STUDIO_MEMBER_TOKEN_TTL,
          {
            studioId,
            userEmailExisted,
            inviter: actorFull.id,
            alias,
            description,
            assignAllWorkingTimes,
            assignAllServices,
            link: false,
          },
        );
        const inviteUrl = `${process.env.CLIENT_URL}/invitation?token=${encodeURIComponent(
          token,
        )}&email=${encodeURIComponent(email)}&pwd=${userEmailExisted === false}&uId=${user.id}`;
        const mailSenderService: MailSenderService = diManagerV2.get(
          DiToken.MAIL_SENDER,
        );
        await mailSenderService.sendStudioMemberInvitationEmail(
          [email],
          actorFull.name,
          studio.name,
          inviteUrl,
          actorFull.language,
        );
      }

      // Create the relationship
      if (userEmailExisted) return { relationship: {}, userEmailExisted };

      const relationship = await this.insertEmployee(
        user.id,
        studioId,
        alias,
        description,
      );

      // Assign working time initially
      if (assignAllWorkingTimes) {
        const seWorkingTimeService = diManagerV2.get(
          DiToken.StudioEmployeeWorkingTime,
        );

        await seWorkingTimeService.assignInitialWorkingTime(
          studioId,
          relationship.id,
        );
      }

      // Assign service & extras initially
      if (assignAllServices) {
        await this.assignAllServices(studioId, user.id, actorId);
      }

      //  Fire event
      const eventBusService: EventBusService = diManagerV2.get(
        DiToken.EVENT_BUS,
      );
      eventBusService.emit(EventTypes.Employee.Added, relationship);
      return relationship;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async removeEmployee(employeeId: string, studioId: string, actorId: string) {
    try {
      const relationShip = await StudioEmployee.findOne({
        where: {
          studioId: studioId,
          employeeId: employeeId,
        },
      });

      if (!relationShip) throw new Error("Not existed");

      if (relationShip.role === StudioEmployeeRole.OWNER)
        throw new Error("Can't remove owner");

      const actorRelationship = await StudioEmployee.findOne({
        where: {
          studioId: studioId,
          employeeId: actorId,
        },
      });
      if (!actorRelationship) throw new Error("Actor not in studio");

      if (
        actorRelationship.role === StudioEmployeeRole.MANAGER &&
        relationShip.role === StudioEmployeeRole.MANAGER
      )
        throw new Error("Can't remove manager by a manager");

      // Delete all assigned services and serviceExtras
      const serviceService = diManager.get(SERVICE_TOKEN.SERVICE);
      const servicesV2: any[] = await serviceService.getByStudio(studioId);
      const serviceEmployeeService = diManager.get(
        SERVICE_TOKEN.SERVICE_EMPLOYEE,
      );
      const serviceExtraEmployeeService = diManager.get(
        SERVICE_TOKEN.SERVICE_EXTRA_EMPLOYEE,
      );
      const assignedServices = servicesV2.find(
        (e) => e?.employee?.id === employeeId,
      );
      const seId: string[] = [];
      const seeId: string[] = [];
      for (const sc of assignedServices.serviceCatalogs) {
        for (const sg of sc.serviceGroups) {
          for (const s of sg.services) {
            seId.push(s.id);
            for (const se of s.serviceExtras) {
              seeId.push(se.id);
            }
          }
        }
      }
      await Promise.all(
        seId.map((id) =>
          serviceEmployeeService.delete(
            { serviceId: id, employeeId: employeeId },
            false,
          ),
        ),
      );
      await Promise.all(
        seeId.map((id) =>
          serviceExtraEmployeeService.delete(
            { serviceExtraId: id, employeeId: employeeId },
            false,
          ),
        ),
      );

      // Delete the relationship
      await relationShip.destroy();

      return true;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async updateRelationship(input: UpdateStudioEmployeeInput) {
    try {
      const { studioId, employeeId, role, actorId, alias, description } = input;
      const error =
        isStringError(studioId, "studioId") ||
        isStringError(employeeId, "employeeId") ||
        isStringError(role, "role");
      if (error) throw new Error(String(error));
      const relationshipToUpdate = await StudioEmployee.findOne({
        where: {
          studioId: studioId,
          employeeId: employeeId,
        },
      });
      if (!relationshipToUpdate) throw new Error("Not found");

      const roleIsChanged = relationshipToUpdate.role !== role;

      // Remove "owner" role is not possible
      if (
        relationshipToUpdate.role === StudioEmployeeRole.OWNER &&
        roleIsChanged
      )
        throw new Error("Can't change owner");

      // Change role to employee
      // Owner can change to employee
      // Manager can change to employee
      if (role === StudioEmployeeRole.EMPLOYEE) {
        relationshipToUpdate.role = StudioEmployeeRole.EMPLOYEE;
        relationshipToUpdate.alias = alias ?? "";
        relationshipToUpdate.description = description ?? "";
        await relationshipToUpdate.save();
        return relationshipToUpdate;
      }

      // Change role to manager
      // Owner can change to manager
      if (role === StudioEmployeeRole.MANAGER) {
        const actorRelationship = await StudioEmployee.findOne({
          where: {
            studioId: studioId,
            employeeId: actorId,
          },
        });
        if (!actorRelationship) throw new Error("Actor not in studio");
        if (
          actorRelationship.role !== StudioEmployeeRole.OWNER &&
          roleIsChanged
        )
          throw new Error("Only owner can promote manager");
        relationshipToUpdate.role = StudioEmployeeRole.MANAGER;
        relationshipToUpdate.alias = alias ?? "";
        relationshipToUpdate.description = description ?? "";
        await relationshipToUpdate.save();
        return relationshipToUpdate;
      }

      // NOT Change role to owner
      if (role === StudioEmployeeRole.OWNER && !roleIsChanged) {
        relationshipToUpdate.alias = alias ?? "";
        relationshipToUpdate.description = description ?? "";
        await relationshipToUpdate.save();
        return relationshipToUpdate;
      }
      throw new Error(`Can't change role to ${role}`);
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async acceptInvitation(
    token: string,
    userId: string,
    email: string,
    password?: string,
  ) {
    try {
      const error =
        isStringError(token, "token") ||
        isStringError(userId, "userId") ||
        isStringError(email, "email");
      if (error) throw new Error(String(error));

      const userTokenService: UserTokenService = diManagerV2.get(
        DiToken.USER_TOKEN,
      );
      const userToken = await userTokenService.findToken(
        userId,
        TokenType.STUDIO_MEMBER_INVITATION,
        token,
      );

      if (!userToken) throw new Error("Invitation not found");
      // Check if there is an account associated with the email
      const {
        studioId,
        inviter,
        assignAllServices,
        assignAllWorkingTimes,
        alias,
        description,
      }: InvitationMetadata = JSON.parse(userToken.metadata);

      const userService = diManager.get(SERVICE_TOKEN.USER);
      const userModel = userService.getModel();
      let user = await userModel.findOne({ where: { email } });

      if (!user && isStringError(password))
        throw new Error("Password required");

      // Verify the token
      const verificationResult = await userTokenService.verify(
        userId,
        TokenType.STUDIO_MEMBER_INVITATION,
        token,
      );
      if (!verificationResult) throw new Error("Token verification failed");

      /**
       * DONE VALIDATION - START ASSIGNING THE ACCOUNT
       */
      const userRoleService: UserRoleService = diManagerV2.get(
        DiToken.USER_ROLE,
      );

      // Case 2.2.2.1: If account is already existed
      if (user) {
        // Create the relationship
        const relationship = await this.insertEmployee(
          user.id,
          studioId,
          alias ?? "",
          description ?? "",
        );
        // Assign working time initially
        if (assignAllWorkingTimes) {
          const seWorkingTimeService = diManagerV2.get(
            DiToken.StudioEmployeeWorkingTime,
          );
          await seWorkingTimeService.assignInitialWorkingTime(
            studioId,
            relationship.id,
          );
        }
        // Assign service & extras initially
        if (assignAllServices) {
          await this.assignAllServices(studioId, user.id, inviter);
        }
      }

      // Case 2.1.1: If no user is found with this account
      // then convert the placeholder account with this account
      if (!user) {
        user = await userModel.findByPk(userId);
        if (!user)
          throw new Error("Error can't find the created placeholder account");

        // Update password
        const passwordHashed = await bcrypt.hash(password as string, 10);
        await userService.updatePassword(userId, passwordHashed);

        // Set the email to the placeholder account
        user.email = email;
      }
      // Verify the email
      user.emailVerified = true;
      await user.save();

      // Set account role to manager & customer (if needed)
      await userRoleService.assignByLevel(
        userId,
        Constants.ROLE_MANAGER_LEVEL,
        inviter,
      );
      await userRoleService.assignByLevel(
        userId,
        Constants.ROLE_CUSTOMER_LEVEL,
        inviter,
      );

      // Notify inviter that the user has accepted the invitation
      const mailSenderService: MailSenderService = diManagerV2.get(
        DiToken.MAIL_SENDER,
      );
      const inviterUser = await userModel.findByPk(inviter);
      if (inviterUser.email) {
        const studio = await Studio.findByPk(studioId);
        if (!studio) throw newError(ErrorEnum.NotFound);
        await mailSenderService.sendStudioMemberInvitationAcceptanceEmail(
          [inviterUser.email],
          inviterUser?.name ?? "",
          user?.name,
          studio?.name,
          "invitor",
          inviterUser.language,
        );
        await mailSenderService.sendStudioMemberInvitationAcceptanceEmail(
          [user.email],
          inviterUser?.name ?? "",
          user?.name,
          studio?.name,
          "invitee",
          user.language,
        );
      }

      return true;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async declineInvitation(token: string, userId: string, email: string) {
    try {
      const error =
        isStringError(token, "token") ||
        isStringError(userId, "userId") ||
        isStringError(email, "email");
      if (error) throw new Error(String(error));

      const userService = diManager.get(SERVICE_TOKEN.USER);
      const userModel = userService.getModel();
      const user = await userModel.findByPk(userId);
      if (!user) throw new Error("Error user not found");

      const userTokenService: UserTokenService = diManagerV2.get(
        DiToken.USER_TOKEN,
      );
      const userToken = await userTokenService.findToken(
        userId,
        TokenType.STUDIO_MEMBER_INVITATION,
        token,
      );

      if (!userToken) throw new Error("Invitation not found");

      // Extract metadata
      const { studioId, inviter }: InvitationMetadata = JSON.parse(
        userToken.metadata,
      );

      // Verify the token
      const verificationResult = await userTokenService.verify(
        userId,
        TokenType.STUDIO_MEMBER_INVITATION,
        token,
      );
      if (!verificationResult) throw new Error("Token verification failed");

      // Notify inviter that the user has declined the invitation
      const mailSenderService: MailSenderService = diManagerV2.get(
        DiToken.MAIL_SENDER,
      );
      const inviterUser = await userModel.findByPk(inviter);
      if (inviterUser.email) {
        const studio = await Studio.findByPk(studioId);
        await mailSenderService.sendStudioMemberInvitationDeclineEmail(
          [inviterUser.email],
          inviterUser?.name ?? "",
          user?.name ?? "Unknown user",
          studio?.name ?? "Unknown studio",
          (inviter as any).language,
        );
      }
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async emailExisted(email: string) {
    try {
      if (!email) throw new Error("Email required");
      const userService = diManager.get(SERVICE_TOKEN.USER);
      const userModel = userService?.getModel();
      const user = await userModel.findOne({ where: { email } });
      return !!user;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async parseInvitation(token: string, userId: string, email: string) {
    try {
      const userToken = await this.getInvitation(token, userId);
      if (!userToken) throw new Error("Invitation not found");
      // Extract metadata
      const userService = diManager.get(SERVICE_TOKEN.USER);
      const userModel = userService.getModel();
      const { studioId, inviter }: InvitationMetadata = JSON.parse(
        userToken.metadata,
      );

      const studio = await Studio.findByPk(studioId);
      if (!studio) throw newError(ErrorEnum.NotFound);
      const inviterUser = await userModel.findByPk(inviter);

      const inviteeUser = await userModel.findOne({ where: { email } });
      return {
        inviter: inviterUser.name,
        studio: studio.name,
        userExisted: !!inviteeUser,
      };
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async getInvitation(token: string, userId: string) {
    try {
      const userTokenService: UserTokenService = diManagerV2.get(
        DiToken.USER_TOKEN,
      );
      const userToken = await userTokenService.findToken(
        userId,
        TokenType.STUDIO_MEMBER_INVITATION,
        token,
      );
      if (!userToken) return null;
      return userToken;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async linkEmail(
    relationshipId: string,
    email: string,
    actor: StudioEmployeeActor,
  ) {
    try {
      const relationship = await this.getById(relationshipId);
      if (!relationship) throw new Error("Relationship not found");

      const canManage = await this.canManageStudio(
        actor.id,
        relationship.studioId,
      );
      if (!canManage) throw new Error("Prohibited");

      const userService = diManager.get(SERVICE_TOKEN.USER);
      const userModel = userService.getModel();
      const user = await userModel.findOne({
        where: { email },
      });
      if (user) throw new Error("Email existed");

      const employeeUser = await userModel.findByPk(relationship.employeeId);
      if (!employeeUser) throw new Error("Team member user not found");
      if (employeeUser.email)
        throw new Error("Team member already linked with an email");

      const studioService = diManagerV2.get(DiToken.STUDIO);
      const studio = await studioService.getById(relationship.studioId);

      // Send invitation email
      const actorFull = await userModel.findOne({ where: { id: actor.id } });
      const userTokenService: UserTokenService = diManagerV2.get(
        DiToken.USER_TOKEN,
      );
      const token = await userTokenService.create(
        employeeUser.id,
        TokenType.STUDIO_MEMBER_INVITATION,
        Constants.STUDIO_MEMBER_TOKEN_TTL,
        {
          studioId: studio.id,
          userEmailExisted: false,
          inviter: actorFull.id,
          alias: relationship.alias,
          description: relationship.description,
          assignAllWorkingTimes: false,
          assignAllServices: false,
          link: true,
        },
      );
      const inviteUrl = `${process.env.CLIENT_URL}/invitation?token=${encodeURIComponent(
        token,
      )}&email=${encodeURIComponent(email)}&pwd=${true}&uId=${employeeUser.id}`;
      const mailSenderService: MailSenderService = diManagerV2.get(
        DiToken.MAIL_SENDER,
      );
      await mailSenderService.sendStudioMemberInvitationEmail(
        [email],
        actorFull.name,
        studio.name,
        inviteUrl,
        user.language,
      );
      return true;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  // Assign every service & extra of the studio to the employee
  private async assignAllServices(
    studioId: string,
    employeeId: string,
    actorId: string,
  ) {
    const serviceService = diManager.get(SERVICE_TOKEN.SERVICE);
    const serviceEmployeeService = diManager.get(
      SERVICE_TOKEN.SERVICE_EMPLOYEE,
    );
    const serviceExtraEmployeeService = diManager.get(
      SERVICE_TOKEN.SERVICE_EXTRA_EMPLOYEE,
    );
    const { services, serviceExtras } =
      await serviceService.getAllServicesByStudio(studioId);
    await serviceEmployeeService.multiUpdate({
      studioId,
      changedServices: services.map((s: any) => ({
        employeeId,
        serviceId: s.id,
        durationInMinutes: s.durationInMinutes,
        price: s.price,
      })),
      actorId,
    });
    await serviceExtraEmployeeService.multiUpdate({
      studioId,
      changedServices: serviceExtras.map((se: any) => ({
        employeeId,
        serviceExtraId: se.id,
        durationInMinutes: se.durationInMinutes,
        price: se.price,
      })),
      actorId,
    });
  }
}

/**
 * @deprecated
 */
export async function deleteRelationship(id: string) {
  try {
    await StudioEmployee.destroy({
      where: {
        id: id,
      },
    });
    return true;
  } catch (err: any) {
    throw new Error(err);
  }
}
