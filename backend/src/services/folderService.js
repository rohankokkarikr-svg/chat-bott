import { AiServiceError } from './ai/aiErrors.js';
import { assertValidUuid } from './conversationService.js';
import { createUserSupabaseClient } from './supabaseUserClient.js';

export const ALLOWED_FOLDER_COLORS = [
  '#7c3aed',
  '#3b82f6',
  '#10b981',
  '#f59e0b',
  '#ec4899',
  '#64748b',
];

const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;

function validateFolderName(name) {
  if (typeof name !== 'string' || !name.trim()) {
    throw new AiServiceError('Folder name cannot be empty.', {
      statusCode: 400,
      code: 'INVALID_FOLDER_NAME',
    });
  }
  const cleaned = name.replace(/\s+/g, ' ').trim();
  if (cleaned.length > 40) {
    throw new AiServiceError('Folder name cannot exceed 40 characters.', {
      statusCode: 400,
      code: 'FOLDER_NAME_TOO_LONG',
    });
  }
  return cleaned;
}

function validateFolderColor(color = '#7c3aed') {
  if (typeof color !== 'string' || !HEX_COLOR_REGEX.test(color.trim())) {
    throw new AiServiceError('Folder color must be a valid 6-digit hex color.', {
      statusCode: 400,
      code: 'INVALID_FOLDER_COLOR',
    });
  }
  return color.trim().toLowerCase();
}

/**
 * Manages user-owned conversation folders stored in `folders`.
 */
export function createFolderService(getDb = createUserSupabaseClient) {
  return {
    async listFolders({ userId, accessToken }) {
      const db = getDb(accessToken);
      const { data, error } = await db
        .from('folders')
        .select('id, user_id, name, color, sort_order, created_at, updated_at')
        .eq('user_id', userId)
        .order('sort_order', { ascending: true })
        .order('name', { ascending: true });

      if (error) {
        throw new AiServiceError('Failed to load folders.', {
          statusCode: 500,
          code: 'FOLDERS_FETCH_FAILED',
        });
      }

      return data || [];
    },

    async createFolder({ userId, accessToken, name, color = '#7c3aed' }) {
      const cleanName = validateFolderName(name);
      const cleanColor = validateFolderColor(color);
      const db = getDb(accessToken);

      const { data, error } = await db
        .from('folders')
        .insert({
          user_id: userId,
          name: cleanName,
          color: cleanColor,
        })
        .select('id, user_id, name, color, sort_order, created_at, updated_at')
        .single();

      if (error) {
        if (error.code === '23505') {
          throw new AiServiceError(`A folder named "${cleanName}" already exists.`, {
            statusCode: 409,
            code: 'FOLDER_EXISTS',
          });
        }
        throw new AiServiceError('Failed to create folder.', {
          statusCode: 500,
          code: 'FOLDER_CREATE_FAILED',
        });
      }

      return data;
    },

    async updateFolder({ userId, accessToken, folderId, name, color, sortOrder }) {
      const cleanId = assertValidUuid(folderId, 'folderId');
      const updates = {};

      if (name !== undefined) {
        updates.name = validateFolderName(name);
      }
      if (color !== undefined) {
        updates.color = validateFolderColor(color);
      }
      if (sortOrder !== undefined) {
        if (!Number.isInteger(sortOrder) || sortOrder < 0) {
          throw new AiServiceError('sortOrder must be a non-negative integer.', {
            statusCode: 400,
            code: 'INVALID_SORT_ORDER',
          });
        }
        updates.sort_order = sortOrder;
      }

      if (Object.keys(updates).length === 0) {
        throw new AiServiceError('Provide name, color, or sortOrder to update.', {
          statusCode: 400,
          code: 'NO_UPDATE_FIELDS',
        });
      }

      const db = getDb(accessToken);
      const { data, error } = await db
        .from('folders')
        .update(updates)
        .eq('id', cleanId)
        .eq('user_id', userId)
        .select('id, user_id, name, color, sort_order, created_at, updated_at')
        .maybeSingle();

      if (error) {
        if (error.code === '23505') {
          throw new AiServiceError('A folder with that name already exists.', {
            statusCode: 409,
            code: 'FOLDER_EXISTS',
          });
        }
        throw new AiServiceError('Failed to update folder.', {
          statusCode: 500,
          code: 'FOLDER_UPDATE_FAILED',
        });
      }

      if (!data) {
        throw new AiServiceError('Folder not found.', {
          statusCode: 404,
          code: 'FOLDER_NOT_FOUND',
        });
      }

      return data;
    },

    async deleteFolder({ userId, accessToken, folderId }) {
      const cleanId = assertValidUuid(folderId, 'folderId');
      const db = getDb(accessToken);

      const { data, error } = await db
        .from('folders')
        .delete()
        .eq('id', cleanId)
        .eq('user_id', userId)
        .select('id')
        .maybeSingle();

      if (error) {
        throw new AiServiceError('Failed to delete folder.', {
          statusCode: 500,
          code: 'FOLDER_DELETE_FAILED',
        });
      }

      if (!data) {
        throw new AiServiceError('Folder not found.', {
          statusCode: 404,
          code: 'FOLDER_NOT_FOUND',
        });
      }

      return { deletedId: data.id };
    },
  };
}

export const folderService = createFolderService();
