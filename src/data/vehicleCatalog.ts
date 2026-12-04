import type { CategoriaVeiculo } from '../types';

export interface VehicleCategoryMeta {
  id: CategoriaVeiculo;
  label: string;
  singularLabel: string;
  shortDescription: string;
  defaultCarroceria: string;
  defaultTracao: string;
  defaultCambio: string;
  defaultCombustivel: string;
}

export interface BrandCatalogEntry {
  brand: string;
  popular?: boolean;
  models: readonly string[];
}

export const VEHICLE_CATEGORIES: readonly VehicleCategoryMeta[] = [
  {
    id: 'caminhoes',
    label: 'Caminhões',
    singularLabel: 'Caminhão',
    shortDescription: 'Cavalo mecânico, truck, bitruck, toco, 3/4 e VUC',
    defaultCarroceria: 'Cavalo Mecânico',
    defaultTracao: '6x2',
    defaultCambio: 'Automatizado',
    defaultCombustivel: 'Diesel S10',
  },
  {
    id: 'carretas',
    label: 'Carretas',
    singularLabel: 'Carreta / Semirreboque',
    shortDescription: '3 eixos, Vanderleia, Bitrem, Rodotrem, Sider e Baú',
    defaultCarroceria: 'Carreta 3 Eixos',
    defaultTracao: 'Não se aplica',
    defaultCambio: 'Não se aplica',
    defaultCombustivel: 'Não se aplica',
  },
  {
    id: 'implementos',
    label: 'Implementos',
    singularLabel: 'Implemento',
    shortDescription: 'Baú, frigorífico, caçamba, munck, guincho e tanque',
    defaultCarroceria: 'Baú Carga Seca',
    defaultTracao: 'Não se aplica',
    defaultCambio: 'Não se aplica',
    defaultCombustivel: 'Não se aplica',
  },
  {
    id: 'onibus',
    label: 'Ônibus',
    singularLabel: 'Ônibus / Micro-ônibus',
    shortDescription: 'Rodoviário, Double Decker, urbano, escolar e fretamento',
    defaultCarroceria: 'Ônibus Rodoviário',
    defaultTracao: '6x2',
    defaultCambio: 'Automático',
    defaultCombustivel: 'Diesel S10',
  },
  {
    id: 'utilitarios',
    label: 'Utilitários e Vans',
    singularLabel: 'Utilitário / Van',
    shortDescription: 'VUC, furgão, chassi cabine, van de passageiros e picape',
    defaultCarroceria: 'Van Furgão',
    defaultTracao: '4x2',
    defaultCambio: 'Manual',
    defaultCombustivel: 'Diesel S10',
  },
  {
    id: 'maquinas',
    label: 'Máquinas Pesadas',
    singularLabel: 'Máquina Pesada',
    shortDescription: 'Escavadeira, retro, pá carregadeira, patrol e empilhadeira',
    defaultCarroceria: 'Escavadeira Hidráulica',
    defaultTracao: 'Esteira',
    defaultCambio: 'Hidrostático',
    defaultCombustivel: 'Diesel S10',
  },
  {
    id: 'agricola',
    label: 'Agrícola e Tratores',
    singularLabel: 'Trator / Agrícola',
    shortDescription: 'Trator agrícola, colheitadeira, pulverizador e plantadeira',
    defaultCarroceria: 'Trator Agrícola',
    defaultTracao: '4x4',
    defaultCambio: 'Manual',
    defaultCombustivel: 'Diesel S10',
  },
  {
    id: 'pecas',
    label: 'Peças e Acessórios',
    singularLabel: 'Peça / Acessório',
    shortDescription: 'Motor, câmbio, diferencial, cabine, pneus e climatizador',
    defaultCarroceria: 'Peça / Componente',
    defaultTracao: 'Não se aplica',
    defaultCambio: 'Não se aplica',
    defaultCombustivel: 'Não se aplica',
  },
] as const;

export const VEHICLE_CATEGORY_LABELS: Record<CategoriaVeiculo, string> = {
  caminhoes: 'Caminhões',
  carretas: 'Carretas',
  implementos: 'Implementos',
  onibus: 'Ônibus',
  utilitarios: 'Utilitários e Vans',
  maquinas: 'Máquinas Pesadas',
  agricola: 'Agrícola e Tratores',
  pecas: 'Peças e Acessórios',
};

export const VALID_VEHICLE_CATEGORIES: readonly CategoriaVeiculo[] = VEHICLE_CATEGORIES.map((c) => c.id);

export const VEHICLE_BRANDS_BY_CATEGORY: Record<CategoriaVeiculo, readonly BrandCatalogEntry[]> = {
  caminhoes: [
    {
      brand: 'Scania',
      popular: true,
      models: [
        'R 450',
        'R 450 Plus',
        'R 460 Super',
        'R 500',
        'R 540',
        'R 560 Super',
        'R 440',
        'R 440 Highline',
        'R 440 Streamline',
        'R 480',
        'R 420',
        'R 380',
        'R 620 V8',
        'R 660 V8',
        'S 500',
        'S 540',
        'S 660 V8',
        'G 380',
        'G 400',
        'G 420',
        'G 440',
        'G 450',
        'G 500',
        'P 250',
        'P 270',
        'P 280',
        'P 310',
        'P 320',
        'P 340',
        'P 360',
        'P 410',
        '113H 360',
        '114G 360',
        '124G 360',
        '124G 400',
        '124G 420',
      ],
    },
    {
      brand: 'Volvo',
      popular: true,
      models: [
        'FH 540',
        'FH 460',
        'FH 500',
        'FH 440',
        'FH 420',
        'FH 400',
        'FH 380',
        'FH 16 750',
        'FM 370',
        'FM 380',
        'FM 460',
        'FM 500',
        'FMX 460',
        'FMX 500',
        'FMX 540',
        'VM 220',
        'VM 260',
        'VM 270',
        'VM 290',
        'VM 330',
        'VM 360',
        'VMX 290',
        'VMX 360',
        'NH 12 380',
        'NH 12 420',
        'NL 10 340',
        'NL 12 360',
      ],
    },
    {
      brand: 'Mercedes-Benz',
      popular: true,
      models: [
        'Actros 2651',
        'Actros 2546',
        'Actros 2548',
        'Actros 2646',
        'Actros 2653',
        'Actros 2045',
        'Actros 4160',
        'Arocs 3351',
        'Arocs 4151',
        'Axor 2544',
        'Axor 2540',
        'Axor 2644',
        'Axor 2035',
        'Axor 2036',
        'Axor 2040',
        'Axor 2041',
        'Axor 2536',
        'Axor 3131',
        'Axor 3344',
        'Atego 2426',
        'Atego 2428',
        'Atego 2429',
        'Atego 2430',
        'Atego 3030',
        'Atego 1719',
        'Atego 1726',
        'Atego 1729',
        'Atego 1419',
        'Accelo 815',
        'Accelo 817',
        'Accelo 1016',
        'Accelo 1017',
        'Accelo 1316',
        'Atron 1319',
        'Atron 1635',
        'Atron 2324',
        'Atron 2729',
        'L-1620',
        'L-1622',
        'L-1318',
        'L-1113',
        'LS-1935',
        'LS-1938',
        '710 Plus',
        '915C',
      ],
    },
    {
      brand: 'Volkswagen',
      popular: true,
      models: [
        'Meteor 28.460',
        'Meteor 28.480',
        'Meteor 29.520',
        'Meteor 29.530',
        'Constellation 24.280',
        'Constellation 24.250',
        'Constellation 24.260',
        'Constellation 24.330',
        'Constellation 25.420',
        'Constellation 25.460',
        'Constellation 25.480',
        'Constellation 25.390',
        'Constellation 26.280',
        'Constellation 26.320',
        'Constellation 30.280',
        'Constellation 30.330',
        'Constellation 31.280',
        'Constellation 31.330',
        'Constellation 32.360',
        'Constellation 19.320',
        'Constellation 19.330',
        'Constellation 19.360',
        'Constellation 19.390',
        'Constellation 17.190',
        'Constellation 17.280',
        'Constellation 15.190',
        'Delivery 9.170',
        'Delivery 9.180',
        'Delivery 11.180',
        'Delivery 13.180',
        'Delivery Express',
        'Delivery 8.160',
        'Delivery 10.160',
        'Worker 13.180',
        'Worker 15.180',
        'Worker 17.190',
        'Worker 24.220',
        'Titan 18.310',
        'e-Delivery 11',
        'e-Delivery 14',
      ],
    },
    {
      brand: 'DAF',
      popular: true,
      models: [
        'XF 530',
        'XF 480',
        'XF 510',
        'XF 460',
        'XF 105 460',
        'XF 105 510',
        'CF 450',
        'CF 410',
        'CF 310',
        'CF 85 410',
        'CF 85 460',
        'XD',
      ],
    },
    {
      brand: 'Iveco',
      popular: true,
      models: [
        'S-Way 480',
        'S-Way 540',
        'Hi-Way 440',
        'Hi-Way 480',
        'Hi-Way 560',
        'Hi-Road 440',
        'Stralis 380',
        'Stralis 410',
        'Stralis 420',
        'Stralis 440',
        'Stralis 460',
        'Stralis 480',
        'Tector 240E28',
        'Tector 24-280',
        'Tector 24-300',
        'Tector 17-280',
        'Tector 17-300',
        'Tector 11-190',
        'Tector 9-190',
        'Tector 31-300',
        'Trakker 410',
        'Trakker 440',
        'Eurocargo 170E22',
        'Daily 35-150',
        'Daily 45-170',
        'Daily 55-170',
        'Daily 65-170',
        'Daily 70-170',
      ],
    },
    {
      brand: 'Ford',
      popular: true,
      models: [
        'Cargo 2429',
        'Cargo 2428',
        'Cargo 2422',
        'Cargo 2423',
        'Cargo 2042',
        'Cargo 2842',
        'Cargo 1933',
        'Cargo 1932',
        'Cargo 2932',
        'Cargo 2628',
        'Cargo 2629',
        'Cargo 3133',
        'Cargo 1719',
        'Cargo 1722',
        'Cargo 1723',
        'Cargo 1519',
        'Cargo 1319',
        'Cargo 1119',
        'Cargo 816',
        'Cargo 815',
        'F-4000',
        'F-350',
      ],
    },
    {
      brand: 'MAN',
      popular: true,
      models: ['TGX 28.440', 'TGX 29.440', 'TGX 29.480', 'TGX 33.440', 'TGS'],
    },
    {
      brand: 'Agrale',
      models: ['A8700', 'A10000', '8700', '10000', '14000'],
    },
    {
      brand: 'Hyundai',
      models: ['HD78', 'HD80', 'HR'],
    },
    {
      brand: 'Foton',
      models: ['Aumark S 315', 'Aumark S 715', 'Aumark S 916', 'Aumark S 1217', 'eAumark'],
    },
    {
      brand: 'JAC',
      models: ['iEV1200T', 'E-JT 12.5', 'E-JT 9.5'],
    },
    {
      brand: 'Sinotruk',
      models: ['Howo A7 380', 'Howo A7 420', 'Howo 460'],
    },
    {
      brand: 'International',
      models: ['9800i', 'DuraStar 4400'],
    },
    {
      brand: 'Kia',
      models: ['Bongo K2500'],
    },
    {
      brand: 'XCMG',
      models: ['E7-49T Elétrico'],
    },
  ],

  carretas: [
    {
      brand: 'Randon',
      popular: true,
      models: [
        'Graneleira 3 Eixos',
        'Graneleira 4 Eixos',
        'Basculante 3 Eixos',
        'Bitrem Graneleiro 7 Eixos',
        'Bitrem Basculante',
        'Rodotrem 9 Eixos',
        'Sider 3 Eixos',
        'Sider Vanderleia',
        'Baú Carga Seca',
        'Baú Frigorífico',
        'Prancha Carrega Tudo',
        'Tanque Combustível',
        'Florestal',
        'Porta-Container',
        'Canguru',
      ],
    },
    {
      brand: 'Facchini',
      popular: true,
      models: [
        'Graneleira 3 Eixos',
        'Graneleira 4 Eixos',
        'Bitrem 7 Eixos',
        'Rodotrem 9 Eixos',
        'Basculante 3 Eixos',
        'Sider 3 Eixos',
        'Sider Vanderleia',
        'Baú Frigorífico',
        'Baú Alumínio',
        'Prancha',
        'Tanque',
        'Porta-Container',
      ],
    },
    {
      brand: 'Guerra',
      popular: true,
      models: [
        'Graneleira 3 Eixos',
        'Vanderleia',
        'Bitrem 7 Eixos',
        'Rodotrem 9 Eixos',
        'Sider',
        'Basculante',
        'Baú Carga Seca',
        'Tanque',
        'Prancha',
      ],
    },
    {
      brand: 'Librelato',
      popular: true,
      models: [
        'Graneleira 3 Eixos',
        'Graneleira 4 Eixos',
        'Bitrem',
        'Rodotrem',
        'Basculante',
        'Sider',
        'Baú Frigorífico',
        'Tanque',
        'Prancha',
        'Porta-Container',
      ],
    },
    {
      brand: 'Noma',
      popular: true,
      models: [
        'Graneleira Titanium',
        'Bitrem Titanium',
        'Rodotrem Titanium',
        'Basculante',
        'Sider',
        'Baú',
        'Tanque',
      ],
    },
    {
      brand: 'Rodofort',
      popular: true,
      models: ['Sider', 'Baú Carga Seca', 'Graneleira', 'Basculante', 'Bitrem', 'Rodotrem', 'Prancha'],
    },
    {
      brand: 'Krone',
      models: ['Sider', 'Baú Frigorífico', 'Carga Seca', 'Porta-Container'],
    },
    {
      brand: 'Schiffer',
      models: ['Basculante', 'Graneleira', 'Bitrem', 'Rodotrem', 'Prancha', 'Florestal'],
    },
    {
      brand: 'Pastre',
      models: ['Basculante 3 Eixos', 'Bitrem Basculante', 'Rodotrem Basculante', 'Graneleira'],
    },
    {
      brand: 'Rossetti',
      models: ['Basculante', 'Graneleira', 'Prancha', 'Canavieira'],
    },
    {
      brand: 'Recrusul',
      models: ['Baú Frigorífico', 'Isotérmica', 'Sider'],
    },
    {
      brand: 'Ibiporã',
      models: ['Baú Frigorífico', 'Sider', 'Graneleira'],
    },
    {
      brand: 'Gotti',
      models: ['Prancha 3 Eixos', 'Prancha 4 Eixos', 'Carrega Tudo'],
    },
    {
      brand: 'Triel-HT',
      models: ['Tanque', 'Boiadeira', 'Graneleira', 'Silo'],
    },
  ],

  implementos: [
    {
      brand: 'Randon',
      popular: true,
      models: ['Caçamba Basculante', 'Baú Carga Seca', 'Baú Frigorífico', 'Sider', 'Tanque'],
    },
    {
      brand: 'Facchini',
      popular: true,
      models: ['Baú Alumínio', 'Baú Frigorífico', 'Sider', 'Caçamba Basculante', 'Carroceria Aberta'],
    },
    {
      brand: 'Rossetti',
      popular: true,
      models: ['Caçamba Basculante', 'Roll-on Roll-off', 'Poliguindaste', 'Carroceria Mineração'],
    },
    {
      brand: 'Pastre',
      popular: true,
      models: ['Caçamba Basculante', 'Carroceria Graneleira', 'Roll-on Roll-off'],
    },
    {
      brand: 'Madal Palfinger',
      popular: true,
      models: ['Guindauto / Munck MD 300', 'Munck MD 450', 'Munck PK 15500', 'Munck PK 23500', 'Munck PK 45000'],
    },
    {
      brand: 'Argos',
      popular: true,
      models: ['Guindauto AGI 15.5', 'Guindauto AGI 25.0', 'Guindauto AGI 45.0'],
    },
    {
      brand: 'TKA',
      models: ['Guindaste Veicular 10.700', 'Guindaste Veicular 23.700', 'Guindaste Veicular 45.700'],
    },
    {
      brand: 'Hyva',
      models: ['Guindaste Articulado', 'Poliguindaste', 'Roll-on Roll-off', 'Kit Hidráulico'],
    },
    {
      brand: 'Ibiporã',
      models: ['Baú Frigorífico', 'Baú Isotérmico', 'Sider'],
    },
    {
      brand: 'Recrusul',
      models: ['Baú Frigorífico', 'Baú Isotérmico', 'Câmara Fria'],
    },
    {
      brand: 'Thermo King',
      models: ['V-300', 'V-500', 'T-680', 'T-1080', 'SLXi-300'],
    },
    {
      brand: 'Frigo King',
      models: ['Titanium', 'Flex', 'Titan', 'E-Max'],
    },
    {
      brand: 'Liebherr',
      models: ['Betoneira HTM 804', 'Betoneira HTM 904', 'Betoneira HTM 1004'],
    },
    {
      brand: 'Convicta',
      models: ['Betoneira 8m³', 'Betoneira 10m³', 'Bomba de Concreto'],
    },
    {
      brand: 'Usimeca',
      models: ['Coletor Compactador 15m³', 'Coletor Compactador 19m³'],
    },
  ],

  onibus: [
    {
      brand: 'Marcopolo',
      popular: true,
      models: [
        'Paradiso G8 1800 DD',
        'Paradiso G8 1200',
        'Paradiso G7 1800 DD',
        'Paradiso G7 1200',
        'Viaggio 1050',
        'Viaggio 900',
        'Torino',
        'Senior',
        'Audace',
        'Ideale',
        'Volare W9',
        'Volare Fly 9',
        'Volare V8L',
      ],
    },
    {
      brand: 'Mercedes-Benz',
      popular: true,
      models: ['O-500 RSD', 'O-500 RS', 'O-500 R', 'O-500 U', 'OF-1721', 'OF-1724', 'OF-1519', 'LO-916'],
    },
    {
      brand: 'Volvo',
      popular: true,
      models: ['B450R', 'B420R', 'B380R', 'B340R', 'B270F'],
    },
    {
      brand: 'Scania',
      popular: true,
      models: ['K440 IB', 'K400 IB', 'K360 IB', 'K310 IB'],
    },
    {
      brand: 'Comil',
      popular: true,
      models: ['Campione Invictus DD', 'Campione Invictus 1200', 'Svelto', 'Versatile', 'Piá'],
    },
    {
      brand: 'Caio',
      models: ['Apache Vip', 'Mondego', 'Foz Super', 'Solar'],
    },
    {
      brand: 'Mascarello',
      models: ['Roma R6', 'Roma 350', 'Gran Micro', 'Gran Via'],
    },
    {
      brand: 'Irizar',
      models: ['i8', 'i6S', 'Century'],
    },
    {
      brand: 'Volkswagen',
      models: ['17.230 OD', '17.260 OD', '15.190 OD', '9.160 OD'],
    },
    {
      brand: 'Agrale',
      models: ['MA 8.7', 'MA 9.2', 'MA 10.0', 'MT 17.0'],
    },
  ],

  utilitarios: [
    {
      brand: 'Mercedes-Benz',
      popular: true,
      models: [
        'Sprinter 416',
        'Sprinter 417',
        'Sprinter 516',
        'Sprinter 517',
        'Sprinter 315',
        'Sprinter Furgão',
        'Sprinter Chassi',
        'Sprinter Van Passageiros',
      ],
    },
    {
      brand: 'Iveco',
      popular: true,
      models: [
        'Daily 35-150',
        'Daily 35-160',
        'Daily 45-170',
        'Daily 55-170',
        'Daily 70-170',
        'Daily Furgão',
        'Daily Minibus',
      ],
    },
    {
      brand: 'Renault',
      popular: true,
      models: ['Master Furgão L2H2', 'Master Furgão L3H2', 'Master Chassi', 'Master Minibus', 'Master Vitré'],
    },
    {
      brand: 'Fiat',
      popular: true,
      models: ['Ducato Cargo', 'Ducato Maxicargo', 'Ducato Multi', 'Ducato Minibus', 'Scudo', 'Fiorino'],
    },
    {
      brand: 'Ford',
      popular: true,
      models: ['Transit Furgão', 'Transit Chassi', 'Transit Minibus', 'F-250', 'Ranger'],
    },
    {
      brand: 'Hyundai',
      popular: true,
      models: ['HR Chassi', 'HR Baú', 'HR Carroceria'],
    },
    {
      brand: 'Kia',
      models: ['Bongo K2500 Chassi', 'Bongo K2500 Baú', 'Bongo 4x4'],
    },
    {
      brand: 'Volkswagen',
      models: ['Delivery Express', 'Crafter', 'Amarok'],
    },
    {
      brand: 'Peugeot',
      models: ['Boxer Furgão', 'Expert'],
    },
    {
      brand: 'Citroën',
      models: ['Jumper Furgão', 'Jumpy'],
    },
    {
      brand: 'RAM',
      models: ['2500 Laramie', '3500 Limited'],
    },
  ],

  maquinas: [
    {
      brand: 'Caterpillar',
      popular: true,
      models: [
        'Escavadeira 320D2',
        'Escavadeira 320 Next Gen',
        'Escavadeira 336',
        'Retroescavadeira 416F2',
        'Retroescavadeira 416',
        'Pá Carregadeira 924K',
        'Pá Carregadeira 938K',
        'Motoniveladora 120K',
        'Motoniveladora 140K',
        'Trator de Esteira D6T',
        'Rolo CS54B',
      ],
    },
    {
      brand: 'Komatsu',
      popular: true,
      models: ['PC200-8', 'PC210', 'WA200', 'WA320', 'GD555', 'D51EX', 'D61EX'],
    },
    {
      brand: 'Case',
      popular: true,
      models: ['Retroescavadeira 580N', 'Escavadeira CX220C', 'Pá Carregadeira W20F', 'Pá Carregadeira 621E', 'Motoniveladora 845B'],
    },
    {
      brand: 'JCB',
      popular: true,
      models: ['Retroescavadeira 3CX', 'Retroescavadeira 4CX', 'Escavadeira JS200', 'Escavadeira JS220', 'Pá Carregadeira 422ZX', 'Loadall'],
    },
    {
      brand: 'Volvo CE',
      popular: true,
      models: ['EC210', 'EC220', 'L60F', 'L70F', 'L90F', 'L120F', 'G930'],
    },
    {
      brand: 'John Deere',
      popular: true,
      models: ['Escavadeira 210G', 'Retroescavadeira 310L', 'Pá Carregadeira 524K', 'Pá Carregadeira 624K', 'Motoniveladora 670G'],
    },
    {
      brand: 'New Holland',
      models: ['Retroescavadeira B95B', 'Escavadeira E215C', 'Pá Carregadeira 12D', 'Motoniveladora RG140B'],
    },
    {
      brand: 'XCMG',
      models: ['XE225BR', 'LW300KV', 'GR1803BR', 'XC870BR', 'Guindaste QY70K'],
    },
    {
      brand: 'Sany',
      models: ['SY215C', 'SY135C', 'SY75C', 'STG190C'],
    },
    {
      brand: 'Hyundai CE',
      models: ['R220LC-9S', 'HX220S', 'HL757-9S'],
    },
    {
      brand: 'Bobcat',
      models: ['S450', 'S570', 'S650', 'E35'],
    },
    {
      brand: 'LiuGong',
      models: ['835H', '922E', '4180D'],
    },
    {
      brand: 'Hyster',
      models: ['Empilhadeira H50FT', 'Empilhadeira H70FT', 'Empilhadeira H155FT'],
    },
  ],

  agricola: [
    {
      brand: 'John Deere',
      popular: true,
      models: ['5078E', '6110J', '6150J', '6190J', '7200J', '8R 370', 'Colheitadeira S660', 'Colheitadeira S770', 'Pulverizador M4030'],
    },
    {
      brand: 'Massey Ferguson',
      popular: true,
      models: ['MF 4275', 'MF 4292', 'MF 4707', 'MF 6713', 'MF 7725', 'MF 8737'],
    },
    {
      brand: 'New Holland',
      popular: true,
      models: ['TL5.80', 'T6.130', 'T7.245', 'T8.385', 'Colheitadeira CR 7.90', 'Colheitadeira TC 5070'],
    },
    {
      brand: 'Valtra',
      popular: true,
      models: ['A750', 'A950', 'BM110', 'BM125i', 'BH184', 'BH224', 'T250 CVT'],
    },
    {
      brand: 'Case IH',
      popular: true,
      models: ['Farmall 80', 'Puma 185', 'Magnum 340', 'Axial-Flow 7150', 'Patriot 350'],
    },
    {
      brand: 'Jacto',
      models: ['Uniport 2530', 'Uniport 3030', 'Uniport 4530'],
    },
    {
      brand: 'Stara',
      models: ['Imperador 3.0', 'Imperador 4000', 'Princesa'],
    },
    {
      brand: 'Baldan',
      models: ['Plantadeira', 'Grade Aradora', 'Carreta Agrícola'],
    },
  ],

  pecas: [
    {
      brand: 'Scania',
      popular: true,
      models: ['Motor DC13 Completo', 'Caixa Opticruise', 'Diferencial Completo', 'Cabine Completa', 'Eixo Traseiro', 'Módulo ECU'],
    },
    {
      brand: 'Volvo',
      popular: true,
      models: ['Motor D13 Completo', 'Câmbio I-Shift', 'Diferencial Completo', 'Cabine FH', 'Unidade Injetora', 'Turbina'],
    },
    {
      brand: 'Mercedes-Benz',
      popular: true,
      models: ['Motor OM 457', 'Motor OM 460', 'Motor OM 926', 'Câmbio PowerShift', 'Diferencial HL7', 'Cabine Actros / Axor'],
    },
    {
      brand: 'Volkswagen',
      popular: true,
      models: ['Motor MAN D08', 'Motor Cummins ISL', 'Câmbio ZF / V-Tronic', 'Cabine Constellation'],
    },
    {
      brand: 'Iveco',
      popular: true,
      models: ['Motor Cursor 13', 'Motor Cursor 9', 'Câmbio TraXon / AS-Tronic', 'Cabine Hi-Way / Tector'],
    },
    {
      brand: 'DAF',
      models: ['Motor Paccar MX-13', 'Câmbio TraXon', 'Cabine XF'],
    },
    {
      brand: 'Cummins',
      popular: true,
      models: ['Motor ISB', 'Motor ISL', 'Motor ISX', 'Turbina Holset', 'Bomba Injetora'],
    },
    {
      brand: 'ZF',
      models: ['Caixa 16S', 'Caixa TraXon', 'Caixa AS-Tronic', 'Kit Embreagem'],
    },
    {
      brand: 'Eaton',
      models: ['Caixa Fuller', 'Kit Embreagem', 'Eixo Piloto'],
    },
    {
      brand: 'Meritor',
      models: ['Diferencial Completo', 'Coroa e Pinhão', 'Eixo Tração'],
    },
    {
      brand: 'Randon',
      models: ['Quinta Roda', 'Pino Rei', 'Suspensão Pneumática', 'Eixo Carreta'],
    },
    {
      brand: 'Michelin',
      models: ['Pneu 295/80 R22.5', 'Pneu 275/80 R22.5', 'Pneu 215/75 R17.5'],
    },
    {
      brand: 'Pirelli',
      models: ['Pneu 295/80 R22.5', 'Pneu 275/80 R22.5', 'Pneu 11.00 R22'],
    },
    {
      brand: 'Thermo King',
      models: ['Compressor Refrigeração', 'Evaporador', 'Módulo Controlador'],
    },
  ],
};

export const CARROCERIA_BY_CATEGORY: Record<CategoriaVeiculo, readonly string[]> = {
  caminhoes: [
    'Cavalo Mecânico',
    'Cavalo Mecânico Toco (4x2)',
    'Cavalo Mecânico Trucado (6x2)',
    'Cavalo Mecânico Traçado (6x4)',
    'Chassi',
    'Baú',
    'Baú Carga Seca',
    'Baú Frigorífico',
    'Baú Isotérmico',
    'Sider',
    'Graneleiro',
    'Caçamba Basculante',
    'Carroceria Madeira',
    'Carroceria Aberta / Carga Seca',
    'Prancha',
    'Plataforma Auto-Socorro / Guincho',
    'Guincho / Munck',
    'Tanque',
    'Tanque Pipa / Água',
    'Tanque Inox / Leite',
    'Betoneira',
    'Boiadeiro',
    'Florestal',
    'Canavieiro',
    'Poliguindaste / Roll-on Roll-off',
    'Coletor Compactador',
    'Porta-Container',
  ],
  carretas: [
    'Carreta 3 Eixos',
    'Carreta 4 Eixos',
    'Carreta Vanderleia',
    'Bitrem',
    'Bitrem 7 Eixos',
    'Bitrem 9 Eixos',
    'Rodotrem',
    'Graneleiro',
    'Sider',
    'Baú',
    'Baú Frigorífico',
    'Caçamba Basculante',
    'Prancha',
    'Tanque',
    'Florestal',
    'Canavieiro',
    'Porta-Container',
    'Boiadeiro',
    'Canguru',
  ],
  implementos: [
    'Baú Carga Seca',
    'Baú',
    'Baú Frigorífico',
    'Baú Isotérmico',
    'Sider',
    'Caçamba Basculante',
    'Guincho / Munck',
    'Plataforma Auto-Socorro / Guincho',
    'Prancha',
    'Carroceria Madeira',
    'Carroceria Aberta / Carga Seca',
    'Graneleiro',
    'Tanque',
    'Tanque Pipa / Água',
    'Betoneira',
    'Boiadeiro',
    'Poliguindaste / Roll-on Roll-off',
    'Coletor Compactador',
  ],
  onibus: [
    'Ônibus Rodoviário',
    'Ônibus Double Decker (DD)',
    'Ônibus Urbano',
    'Ônibus Fretamento / Turismo',
    'Ônibus Escolar',
    'Micro-ônibus',
    'Chassi Ônibus',
  ],
  utilitarios: [
    'Van Furgão',
    'Van Passageiros',
    'Chassi',
    'Baú',
    'Baú Frigorífico',
    'Carroceria Aberta / Carga Seca',
    'Carroceria Madeira',
    'Picape Cabine Dupla',
    'Picape Cabine Simples',
    'Ambulância / Adaptado',
  ],
  maquinas: [
    'Escavadeira Hidráulica',
    'Retroescavadeira',
    'Pá Carregadeira',
    'Motoniveladora / Patrol',
    'Trator de Esteira',
    'Rolo Compactador',
    'Minicarregadeira',
    'Empilhadeira',
    'Guindaste',
    'Máquina Pesada',
  ],
  agricola: [
    'Trator Agrícola',
    'Colheitadeira',
    'Pulverizador Autopropelido',
    'Plantadeira / Semeadeira',
    'Carreta Agrícola / Bazuca',
    'Implemento Agrícola',
  ],
  pecas: [
    'Peça / Componente',
    'Motor Completo',
    'Caixa de Câmbio',
    'Diferencial / Eixo',
    'Cabine Completa',
    'Pneus e Rodas',
    'Kit Hidráulico / Quinta Roda',
    'Refrigeração / Climatizador',
    'Acessório',
  ],
};

export const ALL_CARROCERIA_OPTIONS: readonly string[] = Array.from(
  new Set(Object.values(CARROCERIA_BY_CATEGORY).flat())
);

export const ALL_TRACAO_OPTIONS: readonly string[] = [
  '4x2',
  '6x2',
  '6x4',
  '8x2',
  '8x4',
  '4x4',
  '6x6',
  '10x4',
  'Esteira',
  'Não se aplica',
];

export const ALL_CAMBIO_OPTIONS: readonly string[] = [
  'Automatizado',
  'Automático',
  'Manual',
  'Hidrostático',
  'Não se aplica',
];

export const ALL_COMBUSTIVEL_OPTIONS: readonly string[] = [
  'Diesel S10',
  'Diesel S500',
  'Diesel',
  'Elétrico',
  'GNV / Biometano',
  'Híbrido',
  'Flex',
  'Gasolina',
  'Não se aplica',
];

export const VEHICLE_COLOR_OPTIONS: readonly string[] = [
  'Branco',
  'Prata',
  'Cinza',
  'Preto',
  'Azul',
  'Vermelho',
  'Amarelo',
  'Verde',
  'Laranja',
  'Vinho',
  'Bege',
  'Outro',
];

export function getCategoryMeta(category: CategoriaVeiculo): VehicleCategoryMeta {
  return VEHICLE_CATEGORIES.find((c) => c.id === category) || VEHICLE_CATEGORIES[0];
}

export function getBrandsForCategory(category: CategoriaVeiculo): readonly BrandCatalogEntry[] {
  return VEHICLE_BRANDS_BY_CATEGORY[category] || VEHICLE_BRANDS_BY_CATEGORY.caminhoes;
}

export function getModelsForBrand(category: CategoriaVeiculo, brand: string): readonly string[] {
  const normalized = (brand || '').trim().toLowerCase();
  if (!normalized) return [];

  const categoryEntries = getBrandsForCategory(category);
  const exactInCategory = categoryEntries.find((e) => e.brand.toLowerCase() === normalized);
  if (exactInCategory) return exactInCategory.models;

  // Fallback across all categories if the seller picked a brand from another category
  for (const entries of Object.values(VEHICLE_BRANDS_BY_CATEGORY)) {
    const match = entries.find((e) => e.brand.toLowerCase() === normalized);
    if (match) return match.models;
  }
  return [];
}

export function getCarroceriasForCategory(category: CategoriaVeiculo): readonly string[] {
  return CARROCERIA_BY_CATEGORY[category] || CARROCERIA_BY_CATEGORY.caminhoes;
}

export function getAllCatalogBrands(): string[] {
  const set = new Set<string>();
  for (const entries of Object.values(VEHICLE_BRANDS_BY_CATEGORY)) {
    for (const entry of entries) {
      set.add(entry.brand);
    }
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'));
}
