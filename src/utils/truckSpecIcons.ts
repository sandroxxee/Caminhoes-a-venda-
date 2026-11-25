export type TruckSpecIconKind =
  | 'tank'
  | 'box'
  | 'sider'
  | 'reefer'
  | 'flatbed'
  | 'tipper'
  | 'chassis'
  | 'tractor'
  | 'ramp'
  | 'crane'
  | 'fuel'
  | 'engine'
  | 'axle'
  | 'gear'
  | 'speed'
  | 'calendar'
  | 'location'
  | 'check';

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

/**
 * Infers the mounted truck body/implement from free-form listing title or description
 * when the structured `carroceria` field is missing.
 */
export function inferImplementFromTruckText(text?: string | null): string | undefined {
  const clean = (text || '').trim();
  if (!clean) return undefined;

  if (/(ba[uú]\s*frigor|c[âa]mara\s*fria|frigor[ií]fic|thermo\s*king|refrigerad[oa])/i.test(clean)) {
    return 'Baú Frigorífico';
  }
  if (/(ba[uú]\s*sider|\bsider\b|lonad[oa])/i.test(clean)) {
    return 'Sider';
  }
  if (/(tanque|pipa|leiteir[oa]|combust[ií]vel\s*inox)/i.test(clean)) {
    return 'Tanque';
  }
  if (/(ca[çc]amba|basculh?ante)/i.test(clean)) {
    return 'Caçamba';
  }
  if (/(munck|guindaste|poli\s*guindaste|roll[\s-]*on)/i.test(clean)) {
    return 'Munck';
  }
  if (/(prancha|guincho|plataforma|cegonha|auto[\s-]*socorro)/i.test(clean)) {
    return 'Prancha';
  }
  if (/(ba[uú]|furg[ãa]o|carga\s*fechada)/i.test(clean)) {
    return 'Baú';
  }
  if (/(grade\s*baixa)/i.test(clean)) {
    return 'Grade Baixa';
  }
  if (/(graneleir[oa])/i.test(clean)) {
    return 'Graneleira';
  }
  if (/(boiadeir[oa])/i.test(clean)) {
    return 'Boiadeiro';
  }
  if (/(carroceria|carga\s*seca|madeira)/i.test(clean)) {
    return 'Carroceria';
  }
  if (/(cavalo\s*mec[âa]nico|\bcavalo\b)/i.test(clean)) {
    return 'Cavalo Mecânico';
  }
  if (/(no\s*chassi|cabine\s*chassi|\bchassi\b|\bchassis\b)/i.test(clean)) {
    return 'Chassi';
  }

  return undefined;
}

/**
 * Classifies a truck implement / body-type string into its exact matching silhouette icon.
 * Returns null if the string is not an implement/body descriptor.
 */
export function classifyImplementIcon(raw: string): TruckSpecIconKind | null {
  const text = (raw || '').trim();
  if (!text) return null;

  if (/(frigor|c[âa]mara\s*fria|refrigerad|thermo\s*king|isot[ée]rmic)/i.test(text)) {
    return 'reefer';
  }
  if (/(sider|lonad[oa])/i.test(text)) {
    return 'sider';
  }
  if (/(tanque|pipa|leiteir|inox)/i.test(text)) {
    return 'tank';
  }
  if (/(ca[çc]amba|bascul)/i.test(text)) {
    return 'tipper';
  }
  if (/(munck|guindaste|poli\s*guindaste|roll[\s-]*on|brook)/i.test(text)) {
    return 'crane';
  }
  if (/(prancha|guincho|plataforma|cegonha|auto[\s-]*socorro)/i.test(text)) {
    return 'ramp';
  }
  if (/(ba[uú]|furg[ãa]o|carga\s*fechada|seco)/i.test(text)) {
    return 'box';
  }
  if (
    /(carroceria|grade\s*baixa|graneleir|carga\s*seca|madeira|boiadeir|florestal|canavieir|aberta)/i.test(
      text
    )
  ) {
    return 'flatbed';
  }
  if (/(cavalo|mec[âa]nico|bitrem|rodotrem|carreta)/i.test(text)) {
    return 'tractor';
  }
  if (/(chassi|chassis)/i.test(text)) {
    return 'chassis';
  }

  return null;
}

/**
 * Returns true if the spec string represents fuel type (Diesel, Gasolina, GNV, Elétrico, etc.).
 */
export function isFuelSpecText(raw: string): boolean {
  return /\b(diesel|gasolina|etanol|gnv|flex|el[eé]tric[oa]|h[ií]brid[oa]|biodiesel)\b/i.test(
    (raw || '').trim()
  );
}

/**
 * Renders crisp, unmistakable automotive & implement vector silhouettes on Canvas 2D
 * across all 6 visual identities and SmartShare posters.
 */
export function drawTruckSpecVectorIcon(
  ctx: CanvasRenderingContext2D,
  kind: TruckSpecIconKind,
  cx: number,
  cy: number,
  size: number,
  color: string,
  innerBg = '#04122d'
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const r = size * 0.5;
  ctx.lineWidth = Math.max(2, size * 0.084);

  switch (kind) {
    case 'tank': {
      // Cylindrical truck tank with top dome hatch, shine line & cradles
      drawRoundedRectPath(ctx, -r * 0.9, -r * 0.44, r * 1.8, r * 0.92, r * 0.44);
      ctx.stroke();
      ctx.fillRect(-r * 0.28, -r * 0.68, r * 0.56, r * 0.22);
      ctx.fillRect(-r * 0.6, -r * 0.06, r * 1.2, r * 0.13);
      ctx.beginPath();
      ctx.moveTo(-r * 0.52, r * 0.48);
      ctx.lineTo(-r * 0.62, r * 0.76);
      ctx.moveTo(r * 0.52, r * 0.48);
      ctx.lineTo(r * 0.62, r * 0.76);
      ctx.moveTo(-r * 0.76, r * 0.76);
      ctx.lineTo(r * 0.76, r * 0.76);
      ctx.stroke();
      break;
    }

    case 'box': {
      // Closed rigid cargo box (Baú / Furgão) with vertical ribs & chassis wheel
      drawRoundedRectPath(ctx, -r * 0.9, -r * 0.68, r * 1.8, r * 1.12, r * 0.12);
      ctx.stroke();
      // Vertical structural panel ribs
      ctx.lineWidth = Math.max(1.5, size * 0.058);
      ctx.beginPath();
      ctx.moveTo(-r * 0.32, -r * 0.66);
      ctx.lineTo(-r * 0.32, r * 0.42);
      ctx.moveTo(r * 0.28, -r * 0.66);
      ctx.lineTo(r * 0.28, r * 0.42);
      // Rear door lock latch bar
      ctx.moveTo(r * 0.62, -r * 0.24);
      ctx.lineTo(r * 0.62, r * 0.14);
      ctx.stroke();
      // Chassis bottom rail + dual wheels
      ctx.lineWidth = Math.max(2, size * 0.078);
      ctx.beginPath();
      ctx.moveTo(-r * 0.9, r * 0.58);
      ctx.lineTo(r * 0.9, r * 0.58);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(-r * 0.46, r * 0.64, r * 0.2, 0, Math.PI * 2);
      ctx.arc(r * 0.46, r * 0.64, r * 0.2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'sider': {
      // Curtain-side Sider body with vertical tarpaulin straps & bottom buckles
      drawRoundedRectPath(ctx, -r * 0.9, -r * 0.66, r * 1.8, r * 1.1, r * 0.1);
      ctx.stroke();
      // Top curtain track bar
      ctx.fillRect(-r * 0.88, -r * 0.66, r * 1.76, r * 0.2);
      // 4 vertical curtain tension straps + buckles
      ctx.lineWidth = Math.max(1.5, size * 0.06);
      [-0.54, -0.18, 0.18, 0.54].forEach((pos) => {
        ctx.beginPath();
        ctx.moveTo(r * pos, -r * 0.44);
        ctx.lineTo(r * pos, r * 0.44);
        ctx.stroke();
        ctx.fillRect(r * pos - r * 0.08, r * 0.22, r * 0.16, r * 0.14);
      });
      // Bottom rail + wheels
      ctx.beginPath();
      ctx.arc(-r * 0.46, r * 0.64, r * 0.19, 0, Math.PI * 2);
      ctx.arc(r * 0.46, r * 0.64, r * 0.19, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'reefer': {
      // Refrigerated Box (Baú Frigorífico) with front chiller unit + crisp snowflake
      drawRoundedRectPath(ctx, -r * 0.68, -r * 0.66, r * 1.58, r * 1.12, r * 0.12);
      ctx.stroke();
      // Front-mounted Thermo King cooling unit
      drawRoundedRectPath(ctx, -r * 0.94, -r * 0.56, r * 0.26, r * 0.54, r * 0.08);
      ctx.fill();
      // Crisp 6-spoke snowflake inside box
      const sx = r * 0.11;
      const sy = -r * 0.1;
      const sr = r * 0.34;
      ctx.lineWidth = Math.max(1.6, size * 0.062);
      for (let i = 0; i < 3; i++) {
        const ang = (i * Math.PI) / 3;
        ctx.beginPath();
        ctx.moveTo(sx - Math.cos(ang) * sr, sy - Math.sin(ang) * sr);
        ctx.lineTo(sx + Math.cos(ang) * sr, sy + Math.sin(ang) * sr);
        ctx.stroke();
      }
      // Chassis wheels
      ctx.beginPath();
      ctx.arc(-r * 0.34, r * 0.64, r * 0.19, 0, Math.PI * 2);
      ctx.arc(r * 0.5, r * 0.64, r * 0.19, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'flatbed': {
      // Open slatted truck cargo bed (Carroceria / Grade Baixa / Graneleira / Madeira)
      // Front headboard post + open side slats
      ctx.beginPath();
      ctx.moveTo(-r * 0.88, -r * 0.62);
      ctx.lineTo(-r * 0.88, r * 0.42);
      ctx.lineTo(r * 0.9, r * 0.42);
      ctx.lineTo(r * 0.9, -r * 0.24);
      ctx.lineTo(-r * 0.88, -r * 0.24);
      ctx.stroke();
      // Horizontal wood/metal plank rail + vertical stake dividers
      ctx.lineWidth = Math.max(1.5, size * 0.06);
      ctx.beginPath();
      ctx.moveTo(-r * 0.86, r * 0.09);
      ctx.lineTo(r * 0.88, r * 0.09);
      ctx.moveTo(-r * 0.3, -r * 0.24);
      ctx.lineTo(-r * 0.3, r * 0.42);
      ctx.moveTo(r * 0.3, -r * 0.24);
      ctx.lineTo(r * 0.3, r * 0.42);
      ctx.stroke();
      // Heavy deck rail + wheels
      ctx.fillRect(-r * 0.9, r * 0.4, r * 1.82, r * 0.14);
      ctx.beginPath();
      ctx.arc(-r * 0.46, r * 0.68, r * 0.2, 0, Math.PI * 2);
      ctx.arc(r * 0.48, r * 0.68, r * 0.2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'tipper': {
      // Tilted dump bucket (Caçamba Basculante) with hydraulic lift piston
      ctx.beginPath();
      ctx.moveTo(-r * 0.88, -r * 0.66);
      ctx.lineTo(-r * 0.64, -r * 0.66);
      ctx.lineTo(-r * 0.64, -r * 0.46);
      ctx.lineTo(r * 0.88, -r * 0.02);
      ctx.lineTo(r * 0.74, r * 0.42);
      ctx.lineTo(-r * 0.74, r * 0.02);
      ctx.closePath();
      ctx.stroke();
      // Hydraulic piston pushing bucket up
      ctx.beginPath();
      ctx.moveTo(-r * 0.46, r * 0.56);
      ctx.lineTo(-r * 0.16, r * 0.18);
      // Chassis frame beam
      ctx.moveTo(-r * 0.88, r * 0.58);
      ctx.lineTo(r * 0.88, r * 0.58);
      ctx.stroke();
      // Wheels
      ctx.beginPath();
      ctx.arc(-r * 0.48, r * 0.66, r * 0.2, 0, Math.PI * 2);
      ctx.arc(r * 0.48, r * 0.66, r * 0.2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'chassis': {
      // Bare heavy-duty chassis (No Chassi / Cabine Chassi)
      // Cab outline on right
      ctx.beginPath();
      ctx.moveTo(r * 0.16, r * 0.34);
      ctx.lineTo(r * 0.16, -r * 0.54);
      ctx.lineTo(r * 0.64, -r * 0.54);
      ctx.lineTo(r * 0.88, -r * 0.08);
      ctx.lineTo(r * 0.88, r * 0.34);
      ctx.closePath();
      ctx.stroke();
      // Exposed steel chassis I-beam rail to the left
      ctx.fillRect(-r * 0.92, r * 0.16, r * 1.1, r * 0.22);
      // Crossmember notches on beam
      ctx.fillRect(-r * 0.72, r * 0.02, r * 0.12, r * 0.14);
      ctx.fillRect(-r * 0.32, r * 0.02, r * 0.12, r * 0.14);
      // Front + rear wheels
      ctx.beginPath();
      ctx.arc(-r * 0.54, r * 0.54, r * 0.24, 0, Math.PI * 2);
      ctx.arc(r * 0.52, r * 0.54, r * 0.24, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'tractor': {
      // Semi-tractor (Cavalo Mecânico) with cab + fifth-wheel hitch saddle
      ctx.beginPath();
      ctx.moveTo(-r * 0.12, r * 0.36);
      ctx.lineTo(-r * 0.12, -r * 0.62);
      ctx.lineTo(r * 0.56, -r * 0.62);
      ctx.lineTo(r * 0.88, -r * 0.1);
      ctx.lineTo(r * 0.88, r * 0.36);
      ctx.closePath();
      ctx.stroke();
      // Cab windshield
      ctx.beginPath();
      ctx.moveTo(r * 0.14, -r * 0.42);
      ctx.lineTo(r * 0.48, -r * 0.42);
      ctx.lineTo(r * 0.68, -r * 0.1);
      ctx.lineTo(r * 0.14, -r * 0.1);
      ctx.closePath();
      ctx.fill();
      // Fifth-wheel coupler saddle behind cab
      ctx.fillRect(-r * 0.88, r * 0.18, r * 0.78, r * 0.2);
      ctx.fillRect(-r * 0.76, -r * 0.02, r * 0.48, r * 0.16);
      // Wheels
      ctx.beginPath();
      ctx.arc(-r * 0.54, r * 0.54, r * 0.24, 0, Math.PI * 2);
      ctx.arc(r * 0.48, r * 0.54, r * 0.24, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'ramp': {
      // Flatbed recovery ramp / Lowboy (Prancha / Guincho / Plataforma)
      ctx.beginPath();
      ctx.moveTo(-r * 0.92, r * 0.44);
      ctx.lineTo(-r * 0.46, r * 0.06);
      ctx.lineTo(r * 0.58, r * 0.06);
      ctx.lineTo(r * 0.58, -r * 0.52);
      ctx.lineTo(r * 0.88, -r * 0.52);
      ctx.stroke();
      // Platform deck thickness
      ctx.fillRect(-r * 0.48, r * 0.08, r * 1.12, r * 0.2);
      // Support rails & wheels
      ctx.beginPath();
      ctx.moveTo(-r * 0.78, r * 0.48);
      ctx.lineTo(r * 0.88, r * 0.48);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(-r * 0.34, r * 0.62, r * 0.2, 0, Math.PI * 2);
      ctx.arc(r * 0.54, r * 0.62, r * 0.2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'crane': {
      // Articulated hydraulic crane (Munck / Guindaste)
      // Pedestal base
      ctx.fillRect(-r * 0.86, r * 0.38, r * 1.72, r * 0.22);
      ctx.fillRect(-r * 0.68, -r * 0.04, r * 0.34, r * 0.44);
      // Articulated boom arm + hook
      ctx.lineWidth = Math.max(2.6, size * 0.11);
      ctx.beginPath();
      ctx.moveTo(-r * 0.52, -r * 0.04);
      ctx.lineTo(r * 0.06, -r * 0.68);
      ctx.lineTo(r * 0.76, -r * 0.28);
      ctx.stroke();
      // Cable + hook
      ctx.lineWidth = Math.max(1.8, size * 0.065);
      ctx.beginPath();
      ctx.moveTo(r * 0.76, -r * 0.28);
      ctx.lineTo(r * 0.76, r * 0.08);
      ctx.arc(r * 0.68, r * 0.16, r * 0.11, 0, Math.PI, false);
      ctx.stroke();
      break;
    }

    case 'fuel': {
      // Unmistakable Diesel fuel pump dispenser with clear screen, hose & nozzle
      drawRoundedRectPath(ctx, -r * 0.7, -r * 0.78, r * 1.0, r * 1.52, r * 0.16);
      ctx.fill();
      // Clear inner display window
      ctx.fillStyle = innerBg;
      drawRoundedRectPath(ctx, -r * 0.52, -r * 0.58, r * 0.64, r * 0.44, r * 0.08);
      ctx.fill();
      // Small diesel drop accent inside lower pump body
      ctx.beginPath();
      ctx.moveTo(-r * 0.2, r * 0.02);
      ctx.quadraticCurveTo(r * 0.04, r * 0.32, -r * 0.2, r * 0.48);
      ctx.quadraticCurveTo(-r * 0.44, r * 0.32, -r * 0.2, r * 0.02);
      ctx.fill();

      // Pump hose + nozzle + solid base
      ctx.fillStyle = color;
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(2.2, size * 0.085);
      ctx.beginPath();
      ctx.moveTo(r * 0.3, -r * 0.34);
      ctx.lineTo(r * 0.56, -r * 0.52);
      ctx.lineTo(r * 0.78, -r * 0.26);
      ctx.lineTo(r * 0.72, r * 0.42);
      ctx.quadraticCurveTo(r * 0.7, r * 0.62, r * 0.48, r * 0.62);
      ctx.lineTo(r * 0.3, r * 0.62);
      ctx.stroke();
      ctx.fillRect(-r * 0.84, r * 0.68, r * 1.28, r * 0.16);
      break;
    }

    case 'engine': {
      // Heavy diesel engine block outline
      ctx.beginPath();
      ctx.moveTo(-r * 0.52, -r * 0.42);
      ctx.lineTo(r * 0.44, -r * 0.42);
      ctx.lineTo(r * 0.64, -r * 0.14);
      ctx.lineTo(r * 0.64, r * 0.44);
      ctx.lineTo(-r * 0.42, r * 0.44);
      ctx.lineTo(-r * 0.52, r * 0.24);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-r * 0.26, -r * 0.68);
      ctx.lineTo(r * 0.28, -r * 0.68);
      ctx.moveTo(0, -r * 0.68);
      ctx.lineTo(0, -r * 0.42);
      ctx.moveTo(-r * 0.88, -r * 0.24);
      ctx.lineTo(-r * 0.88, r * 0.34);
      ctx.moveTo(-r * 0.88, r * 0.05);
      ctx.lineTo(-r * 0.52, r * 0.05);
      ctx.moveTo(r * 0.64, r * 0.14);
      ctx.lineTo(r * 0.88, r * 0.14);
      ctx.moveTo(r * 0.88, -r * 0.18);
      ctx.lineTo(r * 0.88, r * 0.42);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(r * 0.08, -r * 0.2);
      ctx.lineTo(-r * 0.1, r * 0.04);
      ctx.lineTo(r * 0.08, r * 0.04);
      ctx.lineTo(-r * 0.06, r * 0.28);
      ctx.stroke();
      break;
    }

    case 'axle': {
      // Drivetrain axle with dual wheels & center differential hub
      ctx.fillRect(-r * 0.9, -r * 0.58, r * 0.32, r * 1.16);
      ctx.fillRect(r * 0.58, -r * 0.58, r * 0.32, r * 1.16);
      ctx.lineWidth = Math.max(2.4, size * 0.115);
      ctx.beginPath();
      ctx.moveTo(-r * 0.6, 0);
      ctx.lineTo(r * 0.6, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.24, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'gear': {
      // 8-tooth precision mechanical gear cog
      const teeth = 8;
      const outerR = r * 0.84;
      const innerR = r * 0.6;
      ctx.beginPath();
      for (let i = 0; i < teeth * 2; i++) {
        const a = (i * Math.PI) / teeth;
        const rad = i % 2 === 0 ? outerR : innerR;
        const px = Math.cos(a) * rad;
        const py = Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.28, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }

    case 'calendar': {
      drawRoundedRectPath(ctx, -r * 0.84, -r * 0.7, r * 1.68, r * 1.5, r * 0.2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-r * 0.84, -r * 0.24);
      ctx.lineTo(r * 0.84, -r * 0.24);
      ctx.moveTo(-r * 0.4, -r * 0.92);
      ctx.lineTo(-r * 0.4, -r * 0.5);
      ctx.moveTo(r * 0.4, -r * 0.92);
      ctx.lineTo(r * 0.4, -r * 0.5);
      ctx.stroke();
      for (let row = 0; row < 2; row++) {
        for (let col = 0; col < 3; col++) {
          ctx.fillRect(-r * 0.48 + col * r * 0.4, r * 0.04 + row * r * 0.32, r * 0.16, r * 0.16);
        }
      }
      break;
    }

    case 'speed': {
      // Odometer / KM dial
      ctx.beginPath();
      ctx.arc(0, r * 0.14, r * 0.8, Math.PI * 0.92, Math.PI * 2.08);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, r * 0.14);
      ctx.lineTo(r * 0.48, -r * 0.34);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, r * 0.14, r * 0.14, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'location': {
      // Crisp map pin with surface-matched cutout pupil
      ctx.beginPath();
      ctx.arc(0, -r * 0.24, r * 0.56, Math.PI, 0, false);
      ctx.quadraticCurveTo(r * 0.56, r * 0.28, 0, r * 0.84);
      ctx.quadraticCurveTo(-r * 0.56, r * 0.28, -r * 0.56, -r * 0.24);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = innerBg;
      ctx.beginPath();
      ctx.arc(0, -r * 0.24, r * 0.22, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    default: {
      // Verified check circle
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.74, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-r * 0.34, r * 0.02);
      ctx.lineTo(-r * 0.08, r * 0.28);
      ctx.lineTo(r * 0.38, -r * 0.26);
      ctx.stroke();
      break;
    }
  }

  ctx.restore();
}
