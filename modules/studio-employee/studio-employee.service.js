import { Op, where } from "sequelize";
import { models, StudioEmployee } from "../../db/model_registry.js";
import { isStringError } from "../../helper/endpoint_validator.js";
import { BaseService } from "../core/base-service.js";
import {
  DiToken,
  SERVICE_MODEL_TOKEN,
  SERVICE_TOKEN,
} from "../core/service-token.js";
import { diManager, diManagerV2 } from "../../main.js";
import { Constants } from "../../consts.js";
import { TokenType } from "../../src/modules/user-token/user-token.model.js";
import bcrypt from "bcrypt";
import { EventTypes } from "../../src/modules/events/event-types.js";

export class StudioEmployeeService extends BaseService {
  async getOwnerOfStore(studioId) {
    try {
      const model = this.getModel();
      const ownerRelationship = await model.findOne({
        where: {
          studioId,
          role: "owner",
        },
        raw: true,
      });

      const userService = diManager.get(SERVICE_TOKEN.USER);
      const ownerUser = await userService.getUserById(
        ownerRelationship.employeeId,
      );

      return {
        ...ownerUser,
        relationship: ownerRelationship,
      };
    } catch (err) {
      throw new Error(err);
    }
  }

  async getOwnerEmail(studioId) {
    try {
      const owner = await this.getOwnerOfStore(studioId);
      if (owner) {
        const userService = diManager.get(SERVICE_TOKEN.USER);
        const ownerUser = await userService.getUserById(owner.employeeId);
        if (ownerUser?.emailVerified) return ownerUser?.email;
      }
      return null;
    } catch (err) {
      throw new Error(err);
    }
  }

  async getById(id) {
    try {
      const model = this.getModel();
      const relationships = await model.findByPk(id);
      return relationships;
    } catch (err) {
      throw new Error(err);
    }
  }

  async getByStudioEmployee(studioId, employeeId) {
    try {
      const model = this.getModel();
      const relationship = await model.findOne({
        where: {
          employeeId: employeeId,
          studioId: studioId,
        },
      });
      return relationship;
    } catch (err) {
      throw new Error(err);
    }
  }

  async getByEmployeeId(employeeId) {
    try {
      const model = this.getModel();
      const relationships = await model.findAll({
        where: { employeeId: employeeId },
      });
      return relationships;
    } catch (err) {
      throw new Error(err);
    }
  }

  async getByStudioId(studioId) {
    try {
      const model = this.getModel();
      const userModel = models[SERVICE_MODEL_TOKEN.USER];
      const relationships = await model.findAll({
        where: { studioId: studioId },
      });
      const employeeIds = relationships.map((se) => se.employeeId);
      let employees = await userModel.findAll({
        where: {
          id: {
            [Op.in]: employeeIds,
          },
        },
      });
      employees = employees.map((e) => {
        const re = relationships.find((r) => r.employeeId === e.id);
        return {
          ...e.get({ plain: true }),
          relationShip: re?.get({ plain: true }) ?? {},
        };
      });
      return employees;
    } catch (err) {
      throw new Error(err);
    }
  }

  async canManageStudio(employeeId, studioId) {
    try {
      const relationships = await StudioEmployee.findAll({
        where: {
          studioId: studioId,
          employeeId: employeeId,
        },
      });
      if (relationships.length) {
        const res = relationships[0];
        return ["owner", "manager"].includes(res.role);
      }
      return false;
    } catch (err) {
      throw new Error(err);
    }
  }

  async isEmployeeInStudio(employeeId, studioId) {
    try {
      const relationship = await StudioEmployee.findAll({
        where: {
          studioId: studioId,
          employeeId: employeeId,
        },
      });
      return relationship.length;
    } catch (err) {
      throw new Error(err);
    }
  }

  async insertEmployee(employeeId, studioId, alias, description) {
    try {
      if (await this.isEmployeeInStudio(employeeId, studioId))
        throw new Error("Already assigned");

      const newRelationShip = await StudioEmployee.create({
        employeeId: employeeId,
        studioId: studioId,
        alias: alias ?? null,
        description: description ?? null,
      });
      return newRelationShip;
    } catch (err) {
      throw new Error(err);
    }
  }

  async insertPlaceholderEmployee(
    actor,
    studioId,
    name,
    email,
    alias,
    description,
    assignAllWorkingTimes,
    assignAllServices,
  ) {
    try {
      const error =
        isStringError(studioId, "studioId") ||
        isStringError(actor.id, "actor.id");
      if (error) throw new Error(error);

      const studioService = diManager.get(SERVICE_TOKEN.STUDIO);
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
        const userRoleService = await diManagerV2.get(SERVICE_TOKEN.USER_ROLE);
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
        const userTokenService = diManagerV2.get(SERVICE_TOKEN.USER_TOKEN);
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
        const inviteUrl = `${process.env.CLIENT_URL
          }/invitation?token=${encodeURIComponent(
            token,
          )}&email=${encodeURIComponent(email)}&pwd=${userEmailExisted === false
          }&uId=${user.id}`;
        const mailSenderService = diManagerV2.get(SERVICE_TOKEN.MAIL_SENDER);
        await mailSenderService.sendStudioMemberInvitationEmail(
          [email],
          actorFull.name,
          studio.name,
          inviteUrl,
          actorFull.language,
        );
      }

      // Create the relationship
      let relationship = {};
      if (userEmailExisted) return { relationship, userEmailExisted };

      relationship = await this.insertEmployee(
        user.id,
        studioId,
        alias,
        description,
      );

      // Assign working time initially
      if (assignAllWorkingTimes) {
        const seWorkingTimeService = diManager.get(
          SERVICE_TOKEN.STUDIO_EMPLOYEE_WORKING_TIME,
        );

        await seWorkingTimeService.assignInitialWorkingTime(
          studioId,
          relationship.id,
        );
      }

      // Assign service & extras initially
      if (assignAllServices) {
        const serviceService = diManager.get(SERVICE_TOKEN.SERVICE);
        const serviceEmployeeService = diManager.get(
          SERVICE_TOKEN.SERVICE_EMPLOYEE,
        );
        const serviceExtraEmployeeService = diManager.get(
          SERVICE_TOKEN.SERVICE_EXTRA_EMPLOYEE,
        );
        const { services, serviceExtras } =
          await serviceService.getAllServicesByStudio(studioId);
        let changedServices = [];
        for (const s of services) {
          changedServices.push({
            employeeId: user.id,
            serviceId: s.id,
            durationInMinutes: s.durationInMinutes,
            price: s.price,
          });
        }
        await serviceEmployeeService.multiUpdate({
          studioId,
          changedServices,
          actorId,
        });
        changedServices = [];
        for (const se of serviceExtras) {
          changedServices.push({
            employeeId: user.id,
            serviceExtraId: se.id,
            durationInMinutes: se.durationInMinutes,
            price: se.price,
          });
        }
        await serviceExtraEmployeeService.multiUpdate({
          studioId,
          changedServices,
          actorId,
        });
      }

      //  Fire event
      const eventBusService = diManagerV2.get(DiToken.EVENT_BUS);
      eventBusService.emit(EventTypes.Employee.Added, relationship);
      return relationship;
    } catch (err) {
      throw new Error(err);
    }
  }

  async removeEmployee(employeeId, studioId, actorId) {
    try {
      const relationShip = await StudioEmployee.findOne({
        where: {
          studioId: studioId,
          employeeId: employeeId,
        },
      });

      if (!relationShip) throw new Error("Not existed");

      if (relationShip.role === "owner") throw new Error("Can't remove owner");

      const actorRelationship = await StudioEmployee.findOne({
        where: {
          studioId: studioId,
          employeeId: actorId,
        },
      });

      if (
        actorRelationship.role === "manager" &&
        relationShip.role === "manager"
      )
        throw new Error("Can't remove manager by a manager");

      // Delete all assigned services and serviceExtras
      const serviceService = diManager.get(SERVICE_TOKEN.SERVICE);
      const servicesV2 = await serviceService.getByStudio(studioId);
      const serviceEmployeeService = diManager.get(
        SERVICE_TOKEN.SERVICE_EMPLOYEE,
      );
      const serviceExtraEmployeeService = diManager.get(
        SERVICE_TOKEN.SERVICE_EXTRA_EMPLOYEE,
      );
      const assignedServices = servicesV2.find(
        (e) => e?.employee?.id === employeeId,
      );
      const seId = [];
      const seeId = [];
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
    } catch (err) {
      throw new Error(err);
    }
  }

  async updateRelationship(input) {
    try {
      const { studioId, employeeId, role, actorId, alias, description } = input;
      const error =
        isStringError(studioId, "studioId") ||
        isStringError(employeeId, "employeeId") ||
        isStringError(role, "role");
      if (error) throw new Error(error);
      const model = this.getModel();
      const relationshipToUpdate = await model.findOne({
        where: {
          studioId: studioId,
          employeeId: employeeId,
        },
      });

      const roleIsChanged = relationshipToUpdate?.role !== role;
      if (!relationshipToUpdate) throw new Error("Not found");

      // Remove "owner" role is not possible
      if (relationshipToUpdate.role === "owner" && roleIsChanged)
        throw new Error("Can't change owner");

      // Change role to employee
      // Owner can change to employee
      // Manager can change to employee
      if (role === "employee") {
        relationshipToUpdate.role = "employee";
        relationshipToUpdate.alias = alias ?? "";
        relationshipToUpdate.description = description ?? "";
        await relationshipToUpdate.save();
        return relationshipToUpdate;
      }

      // Change role to manager
      // Owner can change to manager
      if (role === "manager") {
        const actorRelationship = await model.findOne({
          where: {
            studioId: studioId,
            employeeId: actorId,
          },
        });
        if (actorRelationship.role !== "owner" && roleIsChanged)
          throw new Error("Only owner can promote manager");
        relationshipToUpdate.role = "manager";
        relationshipToUpdate.alias = alias ?? "";
        relationshipToUpdate.description = description ?? "";
        await relationshipToUpdate.save();
        return relationshipToUpdate;
      }

      // NOT Change role to owner
      if (role === "owner" && !roleIsChanged) {
        relationshipToUpdate.alias = alias ?? "";
        relationshipToUpdate.description = description ?? "";
        await relationshipToUpdate.save();
        return relationshipToUpdate;
      }
      throw new Error(`Can't change role to ${role}`);
    } catch (err) {
      throw new Error(err);
    }
  }

  async acceptInvitation(token, userId, email, password) {
    try {
      const error =
        isStringError(token, "token") ||
        isStringError(userId, "userId") ||
        isStringError(email, "email");
      if (error) throw new Error(error);

      const userTokenService = diManagerV2.get(SERVICE_TOKEN.USER_TOKEN);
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
      } = JSON.parse(userToken.metadata);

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
      const userRoleService = await diManagerV2.get(SERVICE_TOKEN.USER_ROLE);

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
          const seWorkingTimeService = diManager.get(
            SERVICE_TOKEN.STUDIO_EMPLOYEE_WORKING_TIME,
          );
          await seWorkingTimeService.assignInitialWorkingTime(
            studioId,
            relationship.id,
          );
        }
        // Assign service & extras initially
        if (assignAllServices) {
          const serviceService = diManager.get(SERVICE_TOKEN.SERVICE);
          const serviceEmployeeService = diManager.get(
            SERVICE_TOKEN.SERVICE_EMPLOYEE,
          );
          const serviceExtraEmployeeService = diManager.get(
            SERVICE_TOKEN.SERVICE_EXTRA_EMPLOYEE,
          );
          const { services, serviceExtras } =
            await serviceService.getAllServicesByStudio(studioId);
          let changedServices = [];
          for (const s of services) {
            changedServices.push({
              employeeId: user.id,
              serviceId: s.id,
              durationInMinutes: s.durationInMinutes,
              price: s.price,
            });
          }
          await serviceEmployeeService.multiUpdate({
            studioId,
            changedServices,
            actorId: inviter,
          });
          changedServices = [];
          for (const se of serviceExtras) {
            changedServices.push({
              employeeId: user.id,
              serviceExtraId: se.id,
              durationInMinutes: se.durationInMinutes,
              price: se.price,
            });
          }
          await serviceExtraEmployeeService.multiUpdate({
            studioId,
            changedServices,
            actorId: inviter,
          });
        }
      }

      // Case 2.1.1: If no user is found with this account
      // then convert the placeholder account with this account
      if (!user) {
        user = await userModel.findByPk(userId);
        if (!user)
          throw new Error("Error can't find the created placeholder account");

        // Update password
        const passwordHashed = await bcrypt.hash(password, 10);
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
      const mailSenderService = diManagerV2.get(SERVICE_TOKEN.MAIL_SENDER);
      const inviterUser = await userModel.findByPk(inviter);
      if (inviterUser.email) {
        const studioModel = diManager.get(SERVICE_TOKEN.STUDIO).getModel();
        const studio = await studioModel.findByPk(studioId);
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
    } catch (err) {
      throw new Error(err);
    }
  }

  async declineInvitation(token, userId, email) {
    try {
      const error =
        isStringError(token, "token") ||
        isStringError(userId, "userId") ||
        isStringError(email, "email");
      if (error) throw new Error(error);

      const userService = diManager.get(SERVICE_TOKEN.USER);
      const userModel = userService.getModel();
      const user = await userModel.findByPk(userId);
      if (!user) throw new Error("Error user not found");

      const userTokenService = diManagerV2.get(SERVICE_TOKEN.USER_TOKEN);
      const userToken = await userTokenService.findToken(
        userId,
        TokenType.STUDIO_MEMBER_INVITATION,
        token,
      );

      if (!userToken) throw new Error("Invitation not found");

      // Extract metadata
      const { studioId, inviter } = JSON.parse(userToken.metadata);

      // Verify the token
      const verificationResult = await userTokenService.verify(
        userId,
        TokenType.STUDIO_MEMBER_INVITATION,
        token,
      );
      if (!verificationResult) throw new Error("Token verification failed");

      // Notify inviter that the user has declined the invitation
      const mailSenderService = diManagerV2.get(SERVICE_TOKEN.MAIL_SENDER);
      const inviterUser = await userModel.findByPk(inviter);
      if (inviterUser.email) {
        const studioModel = diManager.get(SERVICE_TOKEN.STUDIO).getModel();
        const studio = await studioModel.findByPk(studioId);
        await mailSenderService.sendStudioMemberInvitationDeclineEmail(
          [inviterUser.email],
          inviterUser?.name ?? "",
          user?.name ?? "Unknown user",
          studio?.name ?? "Unknown studio",
          inviter.language,
        );
      }
    } catch (err) {
      throw new Error(err);
    }
  }

  async emailExisted(email) {
    try {
      if (!email) throw new Error("Email required");
      const userService = diManager.get(SERVICE_TOKEN.USER);
      const userModel = userService?.getModel();
      const user = await userModel.findOne({ where: { email } });
      return !!user;
    } catch (err) {
      throw new Error(err);
    }
  }

  async parseInvitation(token, userId, email) {
    try {
      const userToken = await this.getInvitation(token, userId);
      if (!userToken) throw new Error("Invitation not found");
      // Extract metadata
      const userService = diManager.get(SERVICE_TOKEN.USER);
      const userModel = userService.getModel();
      const { studioId, inviter } = JSON.parse(userToken.metadata);

      const studioModel = diManager.get(SERVICE_TOKEN.STUDIO).getModel();
      const studio = await studioModel.findByPk(studioId);
      const inviterUser = await userModel.findByPk(inviter);

      const inviteeUser = await userModel.findOne({ where: { email } });
      return {
        inviter: inviterUser.name,
        studio: studio.name,
        userExisted: !!inviteeUser,
      };
    } catch (err) {
      throw new Error(err);
    }
  }

  async getInvitation(token, userId) {
    try {
      const userTokenService = diManagerV2.get(SERVICE_TOKEN.USER_TOKEN);
      const userToken = await userTokenService.findToken(
        userId,
        TokenType.STUDIO_MEMBER_INVITATION,
        token,
      );
      if (!userToken) return null;
      return userToken;
    } catch (err) {
      throw new Error(err);
    }
  }

  async linkEmail(relationshipId, email, actor) {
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

      const studioService = diManager.get(SERVICE_TOKEN.STUDIO);
      const studio = await studioService.getById(relationship.studioId);

      // Send invitation email
      const actorFull = await userModel.findOne({ where: { id: actor.id } });
      const userTokenService = diManagerV2.get(SERVICE_TOKEN.USER_TOKEN);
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
      const inviteUrl = `${process.env.CLIENT_URL
        }/invitation?token=${encodeURIComponent(
          token,
        )}&email=${encodeURIComponent(email)}&pwd=${true}&uId=${employeeUser.id}`;
      const mailSenderService = diManagerV2.get(SERVICE_TOKEN.MAIL_SENDER);
      await mailSenderService.sendStudioMemberInvitationEmail(
        [email],
        actorFull.name,
        studio.name,
        inviteUrl,
        user.language,
      );
      return true;
    } catch (err) {
      throw new Error(err);
    }
  }
}

// DEPRECATED THIS

export async function deleteRelationship(id) {
  try {
    await StudioEmployee.destroy({
      where: {
        id: id,
      },
    });
    return true;
  } catch (err) {
    throw new Error(err);
  }
}
