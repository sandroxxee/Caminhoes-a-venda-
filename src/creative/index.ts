export * from './truckVisibilityEnhance';
export * from './creativeRegistry';
export * from './feiraoGridRenderer';
export * from './feiraoIntelligence';
export * from './feiraoVideoRenderer';
export * from './showroomVisualFx';
export {
  computeFocusFromRgbaGrid,
  analyzePhotoSubjectFocus,
  computeSmartCropRect,
  drawSmartCenteredPhoto,
  type SmartPhotoFocus,
  type SmartCropPlan,
  type SmartFramingOptions,
} from '../utils/smartPhotoFraming';
export {
  drawTruckSpecVectorIcon,
  type TruckSpecIconKind,
} from '../utils/truckSpecIcons';
export {
  drawConcessionariaVitrinePoster,
  type ConcessionariaVitrineRenderInput,
  type VitrineHeadlineParts,
  type VitrineBrandWordmark,
  type VitrineSpecEntry,
} from '../utils/concessionariaVitrineRenderer';
