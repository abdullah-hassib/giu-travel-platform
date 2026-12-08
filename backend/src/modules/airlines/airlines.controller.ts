import {
  Body,
  Header,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Req,
  UseGuards,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiOperation,
  ApiTags,
  ApiOkResponse,
  ApiCreatedResponse,
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiNotFoundResponse,
  ApiUnauthorizedResponse,
  ApiForbiddenResponse,
  ApiConsumes,
  ApiBody,
  ApiExtraModels,
  ApiPayloadTooLargeResponse,
  getSchemaPath,
} from '@nestjs/swagger';
import { AirlinesService } from './airlines.service';
import { CreateAirlineDto } from './dto/create-airline.dto';
import { UpdateAirlineDto } from './dto/update-airline.dto';
import { AirlineIdParamDto } from './dto/airline-id-param.dto';
import { BaggagePolicyDto } from './dto/baggage-policy.dto';
import { CancellationPolicyDto } from './dto/cancellation-policy.dto';
import { AirlineViewDto } from './dto/airline-view.dto';
import {
  AuthenticatedRequest,
  SessionGuard,
} from '../auth/security/session.guard';
import { Roles, RolesGuard } from '../auth/security/roles.guard';
import { ImageUpload } from '../media-uploads/image-upload.decorator';
import { MAX_IMAGE_BYTES, UploadedImage } from '../media-uploads/media.service';
import { FileInterceptor } from '@nestjs/platform-express';
import { AccountStatusActionDto } from '../administration/dto/account-status.dto';

@ApiTags('Airlines')
@ApiExtraModels(CreateAirlineDto)
@ApiCookieAuth('giu_session')
@Controller('airlines')
@UseGuards(SessionGuard, RolesGuard)
@ApiBadRequestResponse({
  description: 'Invalid profile, identifier or policy; extra fields rejected',
})
@ApiUnauthorizedResponse({ description: 'Active session required' })
@ApiForbiddenResponse({
  description:
    'Required role/provider assignment or completed mandatory password change missing',
})
@ApiNotFoundResponse({ description: 'Airline does not exist' })
@ApiConflictResponse({
  description: 'Airline code already exists or provider state changed',
})
export class AirlinesController {
  constructor(private readonly airlinesService: AirlinesService) {}

  @Post()
  @Header('Cache-Control', 'no-store')
  @ApiCreatedResponse({ type: AirlineViewDto })
  @Roles('admin')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_IMAGE_BYTES, files: 1 },
    }),
  )
  @ApiConsumes('application/json', 'multipart/form-data')
  @ApiBody({
    schema: {
      allOf: [
        { $ref: getSchemaPath(CreateAirlineDto) },
        {
          type: 'object',
          properties: {
            file: {
              type: 'string',
              format: 'binary',
              description:
                'One JPG/PNG logo, max 5 MB; use file or legacy logoUrl, never both',
            },
          },
        },
      ],
    },
  })
  @ApiPayloadTooLargeResponse({ description: 'Logo larger than 5 MB' })
  @ApiOperation({
    summary:
      'FLT-01: create an airline; provision its moderator through administration',
    description:
      'Use JSON name/code/legacy absolute logoUrl, or multipart name/code with one file. Uploaded logos must be JPG/PNG and at most 5 MB. Supply file or logoUrl, never both. Moderator assignment remains a separate administrator command.',
  })
  create(
    @Body() dto: CreateAirlineDto,
    @Req() request: AuthenticatedRequest,
    @UploadedFile() file: UploadedImage | undefined,
  ) {
    return this.airlinesService.create(dto, request.authUser.id, file);
  }

  @Post(':id/logo')
  @Roles('admin', 'airline_moderator')
  @Header('Cache-Control', 'no-store')
  @ImageUpload()
  @ApiCreatedResponse({ type: AirlineViewDto })
  @ApiOperation({
    summary: 'FLT-01/GEN-08: upload or replace the one airline logo',
    description:
      'Administrator or actual assigned airline moderator. JPG/PNG, max 5 MB. Replaces the existing owned file only after the profile and audit transaction commits.',
  })
  logo(
    @Body() _fields: AccountStatusActionDto,
    @Req() request: AuthenticatedRequest,
    @Param() params: AirlineIdParamDto,
    @UploadedFile() file: UploadedImage | undefined,
  ) {
    return this.airlinesService.replaceLogo(request.authUser, params.id, file);
  }

  @Patch(':id')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: AirlineViewDto })
  @Roles('airline_moderator')
  @ApiOperation({
    summary: 'Update the authenticated moderator’s assigned airline',
  })
  update(
    @Param() params: AirlineIdParamDto,
    @Body() dto: UpdateAirlineDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.airlinesService.updateOwnAirline(
      request.authUser.id,
      params.id,
      dto,
    );
  }

  @Put(':id/baggage-policy')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: AirlineViewDto })
  @Roles('airline_moderator')
  @ApiOperation({ summary: 'Update airline baggage policy' })
  updateBaggagePolicy(
    @Param() params: AirlineIdParamDto,
    @Body() dto: BaggagePolicyDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.airlinesService.updateBaggagePolicy(
      request.authUser.id,
      params.id,
      dto,
    );
  }

  @Put(':id/cancellation-policy')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: AirlineViewDto })
  @Roles('airline_moderator')
  @ApiOperation({ summary: 'Update airline cancellation policy' })
  updateCancellationPolicy(
    @Param() params: AirlineIdParamDto,
    @Body() dto: CancellationPolicyDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.airlinesService.updateCancellationPolicy(
      request.authUser.id,
      params.id,
      dto,
    );
  }

  @Get('assigned')
  @Header('Cache-Control', 'no-store')
  @Roles('airline_moderator')
  @ApiOkResponse({ type: AirlineViewDto })
  @ApiOperation({ summary: 'Read the authenticated moderator’s assigned airline' })
  async assigned(@Req() request: AuthenticatedRequest) {
    const airlineId = await this.airlinesService.assertAssigned(request.authUser.id);
    return this.airlinesService.findById(airlineId);
  }

  @Get(':id')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: AirlineViewDto })
  @ApiOperation({ summary: 'Get airline details by ID' })
  findById(@Param() params: AirlineIdParamDto) {
    return this.airlinesService.findById(params.id);
  }
}
