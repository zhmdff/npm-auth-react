import { useAuth } from "../context/AuthContext";
import { User, PagedResult, Role, Permission, AuditLog, SetUserStatusRequest, UserRolesRequest, CreateRoleRequest, CreatePermissionRequest } from "../types";

export const useAdmin = () => {
  const { fetch } = useAuth();

  const getUsers = (Page = 1, PageSize = 20, Search?: string) => {
    const query = new URLSearchParams({ 
      page: Page.toString(), 
      pageSize: PageSize.toString() 
    });
    if (Search) query.append("search", Search);
    return fetch<PagedResult<User>>(`/admin/users?${query.toString()}`);
  };

  const setUserStatus = (UserId: string, IsActive: boolean) => {
    const request: SetUserStatusRequest = { IsActive };
    return fetch<void>(`/admin/users/${UserId}/status`, {
      method: "PATCH",
      body: request
    });
  };

  const deleteUser = (UserId: string) => {
    return fetch<void>(`/admin/users/${UserId}`, {
      method: "DELETE"
    });
  };

  /** For a user who lost their phone. Check who is asking first, because the password is then enough to log in. */
  const disableUserMfa = (UserId: string) => {
    return fetch<void>(`/admin/users/${UserId}/mfa`, {
      method: "DELETE"
    });
  };

  const updateUserRoles = (UserId: string, RoleId: string, Action: "Assign" | "Remove") => {
    const request: UserRolesRequest = { RoleId, Action };
    return fetch<void>(`/admin/users/${UserId}/roles`, {
      method: "PATCH",
      body: request
    });
  };

  const getRoles = () => {
    return fetch<Role[]>(`/admin/roles`);
  };

  const createRole = (Name: string, Description?: string) => {
    const request: CreateRoleRequest = { Name, Description };
    return fetch<Role>(`/admin/roles`, {
      method: "POST",
      body: request
    });
  };

  const getPermissions = () => {
    return fetch<Permission[]>(`/admin/permissions`);
  };

  const createPermission = (Name: string, Description?: string) => {
    const request: CreatePermissionRequest = { Name, Description };
    return fetch<Permission>(`/admin/permissions`, {
      method: "POST",
      body: request
    });
  };

  const assignPermissionToRole = (RoleId: string, PermissionId: string) => {
    return fetch<void>(`/admin/roles/${RoleId}/permissions/${PermissionId}`, {
      method: "POST"
    });
  };

  const removePermissionFromRole = (RoleId: string, PermissionId: string) => {
    return fetch<void>(`/admin/roles/${RoleId}/permissions/${PermissionId}`, {
      method: "DELETE"
    });
  };

  const getAuditLogs = (filters: { 
    UserId?: string; 
    ActionType?: string; 
    IsSuccess?: boolean; 
    From?: string; 
    To?: string; 
    Page?: number; 
    PageSize?: number; 
  } = {}) => {
    const query = new URLSearchParams();
    if (filters.UserId) query.append("userId", filters.UserId);
    if (filters.ActionType) query.append("actionType", filters.ActionType);
    if (filters.IsSuccess !== undefined) query.append("isSuccess", filters.IsSuccess.toString());
    if (filters.From) query.append("from", filters.From);
    if (filters.To) query.append("to", filters.To);
    if (filters.Page) query.append("page", filters.Page.toString());
    if (filters.PageSize) query.append("pageSize", filters.PageSize.toString());
    
    return fetch<PagedResult<AuditLog>>(`/admin/audit?${query.toString()}`);
  };

  return {
    getUsers,
    setUserStatus,
    deleteUser,
    disableUserMfa,
    updateUserRoles,
    getRoles,
    createRole,
    getPermissions,
    createPermission,
    assignPermissionToRole,
    removePermissionFromRole,
    getAuditLogs
  };
};
