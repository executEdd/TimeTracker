// Clasificación de eventos por cliente y actividad.
import { Module } from '@nestjs/common';
import { AliasRule } from './rules/alias.rule';
import { FolderPathRule } from './rules/folder-path.rule';
import { SoftwareHeaderRule } from './rules/software-header.rule';
import { TemporalRule } from './rules/temporal.rule';

@Module({
  providers: [FolderPathRule, SoftwareHeaderRule, AliasRule, TemporalRule],
})
export class ClassificationModule {}
