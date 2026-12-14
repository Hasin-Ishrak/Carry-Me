import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';

import type { AuthUser } from '../common/domain';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { ATTACHMENT_ACCEPT } from './attachment-rules';
import { AttachmentsService } from './attachments.service';

interface UploadedFileLike {
  buffer: Buffer;
  mimetype: string;
  originalname: string;
  size: number;
}

@Controller('parcels/:id/attachments')
export class AttachmentsController {
  constructor(private readonly attachments: AttachmentsService) {}

  @Get()
  @Roles('MERCHANT', 'ADMIN', 'RIDER')
  list(
    @CurrentUser() user: AuthUser,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.attachments.list(user, id);
  }

  @Post()
  @Roles('MERCHANT')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 10 * 1024 * 1024, files: 1 },
    }),
  )
  upload(
    @CurrentUser() user: AuthUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body('kind') kind: string,
    @UploadedFile() file: UploadedFileLike | undefined,
  ) {
    return this.attachments.attach(user, id, kind, file as UploadedFileLike);
  }

  @Delete(':attachmentId')
  @Roles('MERCHANT')
  remove(
    @CurrentUser() user: AuthUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('attachmentId', new ParseUUIDPipe()) attachmentId: string,
  ) {
    return this.attachments.remove(user, id, attachmentId);
  }
}

export { ATTACHMENT_ACCEPT };
