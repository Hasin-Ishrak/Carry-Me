import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { AnyFilesInterceptor } from '@nestjs/platform-express';

import type { AttachmentKind, AuthUser } from '../common/domain';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import type { PendingUpload } from '../attachments/attachments.service';
import {
  AssignParcelDto,
  BulkParcelsDto,
  ChangeParcelStatusDto,
  DeclineAssignmentDto,
  UpdateReceiverDto,
  parseBulkParcels,
} from './dto/parcels.dto';
import { ParcelsService } from './parcels.service';

interface UploadedFileLike {
  fieldname: string;
  buffer: Buffer;
  mimetype: string;
  originalname: string;
  size: number;
}

const FILE_FIELD = /^row-(\d+)-(INVOICE|NOTE)$/;

/** Groups multipart files like `row-0-INVOICE` back onto their parcel row. */
function groupFiles(files: UploadedFileLike[]): Map<number, PendingUpload[]> {
  const grouped = new Map<number, PendingUpload[]>();

  for (const file of files) {
    const match = FILE_FIELD.exec(file.fieldname);
    if (!match) {
      throw new BadRequestException(
        'Attachment fields must look like row-0-INVOICE or row-0-NOTE',
      );
    }
    const index = Number(match[1]);
    const kind = match[2] as AttachmentKind;
    const list = grouped.get(index) ?? [];
    if (list.some((item) => item.kind === kind)) {
      throw new BadRequestException('Each parcel can hold one invoice and one note.');
    }
    list.push({
      kind,
      file: {
        buffer: file.buffer,
        mimetype: file.mimetype,
        originalname: file.originalname,
        size: file.size,
      },
    });
    grouped.set(index, list);
  }

  return grouped;
}

@Controller('parcels')
export class ParcelsController {
  constructor(private readonly parcelsService: ParcelsService) {}

  @Post('bulk')
  @Roles('MERCHANT')
  @UseInterceptors(
    AnyFilesInterceptor({ limits: { fileSize: 10 * 1024 * 1024, files: 20 } }),
  )
  createBulk(
    @CurrentUser() user: AuthUser,
    @Body() dto: BulkParcelsDto,
    @UploadedFiles() files: UploadedFileLike[] | undefined,
  ) {
    return this.parcelsService.createBulk(
      user,
      parseBulkParcels(dto.parcels),
      groupFiles(files ?? []),
    );
  }

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.parcelsService.list(user);
  }

  @Get(':id')
  findOne(
    @CurrentUser() user: AuthUser,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.parcelsService.findOne(user, id);
  }

  @Get(':id/events')
  events(
    @CurrentUser() user: AuthUser,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.parcelsService.events(user, id);
  }

  @Patch(':id')
  @Roles('MERCHANT')
  updateReceiver(
    @CurrentUser() user: AuthUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateReceiverDto,
  ) {
    return this.parcelsService.updateReceiver(user, id, dto);
  }

  @Post(':id/approve')
  @Roles('ADMIN')
  approve(
    @CurrentUser() user: AuthUser,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.parcelsService.approve(user, id);
  }

  @Post(':id/cancel')
  @Roles('MERCHANT')
  cancel(
    @CurrentUser() user: AuthUser,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.parcelsService.cancel(user, id);
  }

  @Post(':id/assign')
  @Roles('ADMIN')
  assign(
    @CurrentUser() user: AuthUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: AssignParcelDto,
  ) {
    return this.parcelsService.assign(user, id, dto.riderId);
  }

  @Post(':id/accept')
  @Roles('RIDER')
  accept(
    @CurrentUser() user: AuthUser,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.parcelsService.acceptAssignment(user, id);
  }

  @Post(':id/decline')
  @Roles('RIDER')
  decline(
    @CurrentUser() user: AuthUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: DeclineAssignmentDto,
  ) {
    return this.parcelsService.declineAssignment(user, id, dto.reason, dto.note);
  }

  @Post(':id/status')
  @Roles('RIDER')
  changeStatus(
    @CurrentUser() user: AuthUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: ChangeParcelStatusDto,
  ) {
    return this.parcelsService.changeStatus(
      user,
      id,
      dto.status,
      dto.note,
      dto.reasonCode,
    );
  }
}
