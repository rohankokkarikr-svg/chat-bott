import { AiServiceError } from '../services/ai/aiErrors.js';
import { ALLOWED_FOLDER_COLORS, folderService } from '../services/folderService.js';

export function createFolderController(folders = folderService) {
  return {
    async listFolders(req, res, next) {
      try {
        const list = await folders.listFolders({
          userId: req.user.id,
          accessToken: req.accessToken,
        });

        res.status(200).json({
          ok: true,
          folders: list,
          colors: ALLOWED_FOLDER_COLORS,
        });
      } catch (error) {
        next(error);
      }
    },

    async createFolder(req, res, next) {
      try {
        const body = req.body ?? {};
        if (typeof body !== 'object' || Array.isArray(body)) {
          throw new AiServiceError('Request body must be a JSON object.', {
            statusCode: 400,
            code: 'INVALID_BODY',
          });
        }

        const created = await folders.createFolder({
          userId: req.user.id,
          accessToken: req.accessToken,
          name: body.name,
          color: body.color,
        });

        res.status(201).json({
          ok: true,
          folder: created,
        });
      } catch (error) {
        next(error);
      }
    },

    async updateFolder(req, res, next) {
      try {
        const body = req.body ?? {};
        if (typeof body !== 'object' || Array.isArray(body)) {
          throw new AiServiceError('Request body must be a JSON object.', {
            statusCode: 400,
            code: 'INVALID_BODY',
          });
        }

        const updated = await folders.updateFolder({
          userId: req.user.id,
          accessToken: req.accessToken,
          folderId: req.params.id,
          name: body.name,
          color: body.color,
          sortOrder: body.sortOrder,
        });

        res.status(200).json({
          ok: true,
          folder: updated,
        });
      } catch (error) {
        next(error);
      }
    },

    async deleteFolder(req, res, next) {
      try {
        const result = await folders.deleteFolder({
          userId: req.user.id,
          accessToken: req.accessToken,
          folderId: req.params.id,
        });

        res.status(200).json({
          ok: true,
          ...result,
        });
      } catch (error) {
        next(error);
      }
    },
  };
}
