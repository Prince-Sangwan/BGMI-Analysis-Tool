import { MapId } from '../types/studio';

export type VehicleSpawnType = 'garage' | 'road' | 'boat';

export interface VehicleSpawnPoint {
  id: string;
  type: VehicleSpawnType;
  u: number;
  v: number;
  label?: string;
}

/**
 * Curated guaranteed/high-priority garage anchors + continuity-verified road &
 * coastal boat spawn points extracted directly from the official 4K map scans.
 */
export const VEHICLE_SPAWNS: Record<MapId, VehicleSpawnPoint[]> = {
  "erangel": [
    {
      "id": "erangel-g-0",
      "type": "garage",
      "u": 0.43,
      "v": 0.505,
      "label": "Pochinki Garage"
    },
    {
      "id": "erangel-g-1",
      "type": "garage",
      "u": 0.495,
      "v": 0.34,
      "label": "Rozhok Garage"
    },
    {
      "id": "erangel-g-2",
      "type": "garage",
      "u": 0.665,
      "v": 0.295,
      "label": "Yasnaya Garage"
    },
    {
      "id": "erangel-g-3",
      "type": "garage",
      "u": 0.215,
      "v": 0.275,
      "label": "Georgopol North"
    },
    {
      "id": "erangel-g-4",
      "type": "garage",
      "u": 0.2,
      "v": 0.35,
      "label": "Georgopol South"
    },
    {
      "id": "erangel-g-5",
      "type": "garage",
      "u": 0.72,
      "v": 0.575,
      "label": "Mylta Garage"
    },
    {
      "id": "erangel-g-6",
      "type": "garage",
      "u": 0.505,
      "v": 0.77,
      "label": "Sosnovka Garage"
    },
    {
      "id": "erangel-g-7",
      "type": "garage",
      "u": 0.73,
      "v": 0.76,
      "label": "Novorepnoye"
    },
    {
      "id": "erangel-g-8",
      "type": "garage",
      "u": 0.185,
      "v": 0.75,
      "label": "Primorsk Garage"
    },
    {
      "id": "erangel-g-9",
      "type": "garage",
      "u": 0.46,
      "v": 0.145,
      "label": "Severny Garage"
    },
    {
      "id": "erangel-g-10",
      "type": "garage",
      "u": 0.85,
      "v": 0.33,
      "label": "Lipovka Garage"
    },
    {
      "id": "erangel-g-11",
      "type": "garage",
      "u": 0.265,
      "v": 0.52,
      "label": "Gatka Road"
    },
    {
      "id": "erangel-g-12",
      "type": "garage",
      "u": 0.422,
      "v": 0.635,
      "label": "West Bridge North"
    },
    {
      "id": "erangel-g-13",
      "type": "garage",
      "u": 0.682,
      "v": 0.625,
      "label": "East Bridge North"
    },
    {
      "id": "erangel-r-0",
      "type": "road",
      "u": 0.2773,
      "v": 0.332
    },
    {
      "id": "erangel-r-1",
      "type": "road",
      "u": 0.8281,
      "v": 0.5
    },
    {
      "id": "erangel-r-2",
      "type": "road",
      "u": 0.3477,
      "v": 0.668
    },
    {
      "id": "erangel-r-3",
      "type": "road",
      "u": 0.5781,
      "v": 0.8242
    },
    {
      "id": "erangel-r-4",
      "type": "road",
      "u": 0.6406,
      "v": 0.4219
    },
    {
      "id": "erangel-r-5",
      "type": "road",
      "u": 0.7539,
      "v": 0.3203
    },
    {
      "id": "erangel-r-6",
      "type": "road",
      "u": 0.457,
      "v": 0.7266
    },
    {
      "id": "erangel-r-7",
      "type": "road",
      "u": 0.2188,
      "v": 0.1836
    },
    {
      "id": "erangel-r-8",
      "type": "road",
      "u": 0.5742,
      "v": 0.3789
    },
    {
      "id": "erangel-r-9",
      "type": "road",
      "u": 0.1211,
      "v": 0.207
    },
    {
      "id": "erangel-r-10",
      "type": "road",
      "u": 0.1133,
      "v": 0.6016
    },
    {
      "id": "erangel-r-11",
      "type": "road",
      "u": 0.8047,
      "v": 0.6172
    },
    {
      "id": "erangel-r-12",
      "type": "road",
      "u": 0.5938,
      "v": 0.2969
    },
    {
      "id": "erangel-r-13",
      "type": "road",
      "u": 0.3633,
      "v": 0.1484
    },
    {
      "id": "erangel-r-14",
      "type": "road",
      "u": 0.5273,
      "v": 0.2773
    },
    {
      "id": "erangel-r-15",
      "type": "road",
      "u": 0.6719,
      "v": 0.7188
    },
    {
      "id": "erangel-r-16",
      "type": "road",
      "u": 0.2773,
      "v": 0.6758
    },
    {
      "id": "erangel-r-17",
      "type": "road",
      "u": 0.1328,
      "v": 0.6758
    },
    {
      "id": "erangel-r-18",
      "type": "road",
      "u": 0.3711,
      "v": 0.3281
    },
    {
      "id": "erangel-r-19",
      "type": "road",
      "u": 0.8438,
      "v": 0.4297
    },
    {
      "id": "erangel-r-20",
      "type": "road",
      "u": 0.4766,
      "v": 0.2031
    },
    {
      "id": "erangel-r-21",
      "type": "road",
      "u": 0.6641,
      "v": 0.8164
    },
    {
      "id": "erangel-r-22",
      "type": "road",
      "u": 0.2773,
      "v": 0.1719
    },
    {
      "id": "erangel-r-23",
      "type": "road",
      "u": 0.8516,
      "v": 0.5703
    },
    {
      "id": "erangel-r-24",
      "type": "road",
      "u": 0.4727,
      "v": 0.8203
    },
    {
      "id": "erangel-r-25",
      "type": "road",
      "u": 0.1172,
      "v": 0.5273
    },
    {
      "id": "erangel-r-26",
      "type": "road",
      "u": 0.6875,
      "v": 0.5117
    },
    {
      "id": "erangel-r-27",
      "type": "road",
      "u": 0.2188,
      "v": 0.6992
    },
    {
      "id": "erangel-r-28",
      "type": "road",
      "u": 0.1289,
      "v": 0.4375
    },
    {
      "id": "erangel-r-29",
      "type": "road",
      "u": 0.4336,
      "v": 0.3711
    },
    {
      "id": "erangel-r-30",
      "type": "road",
      "u": 0.6875,
      "v": 0.3828
    },
    {
      "id": "erangel-r-31",
      "type": "road",
      "u": 0.1406,
      "v": 0.3594
    },
    {
      "id": "erangel-b-0",
      "type": "boat",
      "u": 0.8594,
      "v": 0.3359
    },
    {
      "id": "erangel-b-1",
      "type": "boat",
      "u": 0.2227,
      "v": 0.3242
    },
    {
      "id": "erangel-b-2",
      "type": "boat",
      "u": 0.1016,
      "v": 0.3281
    },
    {
      "id": "erangel-b-3",
      "type": "boat",
      "u": 0.6992,
      "v": 0.6797
    },
    {
      "id": "erangel-b-4",
      "type": "boat",
      "u": 0.4805,
      "v": 0.3242
    },
    {
      "id": "erangel-b-5",
      "type": "boat",
      "u": 0.4492,
      "v": 0.6484
    },
    {
      "id": "erangel-b-6",
      "type": "boat",
      "u": 0.7344,
      "v": 0.8672
    },
    {
      "id": "erangel-b-7",
      "type": "boat",
      "u": 0.1484,
      "v": 0.7734
    },
    {
      "id": "erangel-b-8",
      "type": "boat",
      "u": 0.7891,
      "v": 0.0625
    },
    {
      "id": "erangel-b-9",
      "type": "boat",
      "u": 0.5781,
      "v": 0.2656
    },
    {
      "id": "erangel-b-10",
      "type": "boat",
      "u": 0.0586,
      "v": 0.5898
    },
    {
      "id": "erangel-b-11",
      "type": "boat",
      "u": 0.5547,
      "v": 0.0898
    }
  ],
  "miramar": [
    {
      "id": "miramar-g-0",
      "type": "garage",
      "u": 0.41,
      "v": 0.565,
      "label": "Pecado Road"
    },
    {
      "id": "miramar-g-1",
      "type": "garage",
      "u": 0.51,
      "v": 0.445,
      "label": "Hacienda Garage"
    },
    {
      "id": "miramar-g-2",
      "type": "garage",
      "u": 0.62,
      "v": 0.7,
      "label": "Los Leones"
    },
    {
      "id": "miramar-g-3",
      "type": "garage",
      "u": 0.45,
      "v": 0.43,
      "label": "San Martín"
    },
    {
      "id": "miramar-g-4",
      "type": "garage",
      "u": 0.24,
      "v": 0.385,
      "label": "El Pozo"
    },
    {
      "id": "miramar-g-5",
      "type": "garage",
      "u": 0.32,
      "v": 0.7,
      "label": "Chumacera"
    },
    {
      "id": "miramar-g-6",
      "type": "garage",
      "u": 0.21,
      "v": 0.56,
      "label": "Monte Nuevo"
    },
    {
      "id": "miramar-g-7",
      "type": "garage",
      "u": 0.75,
      "v": 0.53,
      "label": "Impala"
    },
    {
      "id": "miramar-g-8",
      "type": "garage",
      "u": 0.38,
      "v": 0.205,
      "label": "La Cobrería"
    },
    {
      "id": "miramar-g-9",
      "type": "garage",
      "u": 0.62,
      "v": 0.255,
      "label": "Cruz del Valle"
    },
    {
      "id": "miramar-g-10",
      "type": "garage",
      "u": 0.74,
      "v": 0.12,
      "label": "Campo Militar"
    },
    {
      "id": "miramar-g-11",
      "type": "garage",
      "u": 0.155,
      "v": 0.81,
      "label": "Valle del Mar"
    },
    {
      "id": "miramar-r-0",
      "type": "road",
      "u": 0.875,
      "v": 0.1758
    },
    {
      "id": "miramar-r-1",
      "type": "road",
      "u": 0.5313,
      "v": 0.7031
    },
    {
      "id": "miramar-r-2",
      "type": "road",
      "u": 0.668,
      "v": 0.6445
    },
    {
      "id": "miramar-r-3",
      "type": "road",
      "u": 0.5469,
      "v": 0.2188
    },
    {
      "id": "miramar-r-4",
      "type": "road",
      "u": 0.1484,
      "v": 0.207
    },
    {
      "id": "miramar-r-5",
      "type": "road",
      "u": 0.832,
      "v": 0.3359
    },
    {
      "id": "miramar-r-6",
      "type": "road",
      "u": 0.4453,
      "v": 0.6289
    },
    {
      "id": "miramar-r-7",
      "type": "road",
      "u": 0.4063,
      "v": 0.1523
    },
    {
      "id": "miramar-r-8",
      "type": "road",
      "u": 0.668,
      "v": 0.2148
    },
    {
      "id": "miramar-r-9",
      "type": "road",
      "u": 0.3125,
      "v": 0.8477
    },
    {
      "id": "miramar-r-10",
      "type": "road",
      "u": 0.1016,
      "v": 0.2773
    },
    {
      "id": "miramar-r-11",
      "type": "road",
      "u": 0.7305,
      "v": 0.6055
    },
    {
      "id": "miramar-r-12",
      "type": "road",
      "u": 0.8008,
      "v": 0.1719
    },
    {
      "id": "miramar-r-13",
      "type": "road",
      "u": 0.5977,
      "v": 0.082
    },
    {
      "id": "miramar-r-14",
      "type": "road",
      "u": 0.7383,
      "v": 0.4063
    },
    {
      "id": "miramar-r-15",
      "type": "road",
      "u": 0.5234,
      "v": 0.1211
    },
    {
      "id": "miramar-r-16",
      "type": "road",
      "u": 0.1641,
      "v": 0.7148
    },
    {
      "id": "miramar-r-17",
      "type": "road",
      "u": 0.5039,
      "v": 0.7852
    },
    {
      "id": "miramar-r-18",
      "type": "road",
      "u": 0.7188,
      "v": 0.3164
    },
    {
      "id": "miramar-r-19",
      "type": "road",
      "u": 0.7148,
      "v": 0.8359
    },
    {
      "id": "miramar-r-20",
      "type": "road",
      "u": 0.3164,
      "v": 0.1719
    },
    {
      "id": "miramar-r-21",
      "type": "road",
      "u": 0.1992,
      "v": 0.9648
    },
    {
      "id": "miramar-r-22",
      "type": "road",
      "u": 0.2422,
      "v": 0.1875
    },
    {
      "id": "miramar-r-23",
      "type": "road",
      "u": 0.7695,
      "v": 0.7422
    },
    {
      "id": "miramar-r-24",
      "type": "road",
      "u": 0.6367,
      "v": 0.3281
    },
    {
      "id": "miramar-r-25",
      "type": "road",
      "u": 0.375,
      "v": 0.7617
    },
    {
      "id": "miramar-r-26",
      "type": "road",
      "u": 0.6875,
      "v": 0.1484
    },
    {
      "id": "miramar-r-27",
      "type": "road",
      "u": 0.1445,
      "v": 0.4922
    },
    {
      "id": "miramar-r-28",
      "type": "road",
      "u": 0.293,
      "v": 0.918
    },
    {
      "id": "miramar-r-29",
      "type": "road",
      "u": 0.793,
      "v": 0.0742
    },
    {
      "id": "miramar-r-30",
      "type": "road",
      "u": 0.1328,
      "v": 0.3867
    },
    {
      "id": "miramar-r-31",
      "type": "road",
      "u": 0.0625,
      "v": 0.3242
    },
    {
      "id": "miramar-r-32",
      "type": "road",
      "u": 0.2969,
      "v": 0.4258
    },
    {
      "id": "miramar-r-33",
      "type": "road",
      "u": 0.4414,
      "v": 0.8164
    },
    {
      "id": "miramar-r-34",
      "type": "road",
      "u": 0.2578,
      "v": 0.4922
    },
    {
      "id": "miramar-b-0",
      "type": "boat",
      "u": 0.2109,
      "v": 0.7656
    },
    {
      "id": "miramar-b-1",
      "type": "boat",
      "u": 0.9023,
      "v": 0.5508
    },
    {
      "id": "miramar-b-2",
      "type": "boat",
      "u": 0.0625,
      "v": 0.8945
    },
    {
      "id": "miramar-b-3",
      "type": "boat",
      "u": 0.2852,
      "v": 0.9336
    },
    {
      "id": "miramar-b-4",
      "type": "boat",
      "u": 0.8008,
      "v": 0.7227
    },
    {
      "id": "miramar-b-5",
      "type": "boat",
      "u": 0.582,
      "v": 0.8867
    },
    {
      "id": "miramar-b-6",
      "type": "boat",
      "u": 0.9141,
      "v": 0.6758
    },
    {
      "id": "miramar-b-7",
      "type": "boat",
      "u": 0.9531,
      "v": 0.4141
    }
  ],
  "sanhok": [
    {
      "id": "sanhok-g-0",
      "type": "garage",
      "u": 0.48,
      "v": 0.46,
      "label": "Bootcamp Road"
    },
    {
      "id": "sanhok-g-1",
      "type": "garage",
      "u": 0.62,
      "v": 0.33,
      "label": "Paradise Resort"
    },
    {
      "id": "sanhok-g-2",
      "type": "garage",
      "u": 0.45,
      "v": 0.62,
      "label": "Pai Nan"
    },
    {
      "id": "sanhok-g-3",
      "type": "garage",
      "u": 0.3,
      "v": 0.63,
      "label": "Ruins Road"
    },
    {
      "id": "sanhok-g-4",
      "type": "garage",
      "u": 0.32,
      "v": 0.24,
      "label": "Camp Alpha"
    },
    {
      "id": "sanhok-g-5",
      "type": "garage",
      "u": 0.84,
      "v": 0.39,
      "label": "Camp Bravo"
    },
    {
      "id": "sanhok-g-6",
      "type": "garage",
      "u": 0.32,
      "v": 0.84,
      "label": "Camp Charlie"
    },
    {
      "id": "sanhok-g-7",
      "type": "garage",
      "u": 0.84,
      "v": 0.71,
      "label": "Docks Road"
    },
    {
      "id": "sanhok-g-8",
      "type": "garage",
      "u": 0.19,
      "v": 0.4,
      "label": "Ha Tinh"
    },
    {
      "id": "sanhok-r-0",
      "type": "road",
      "u": 0.5977,
      "v": 0.2422
    },
    {
      "id": "sanhok-r-1",
      "type": "road",
      "u": 0.6719,
      "v": 0.2305
    },
    {
      "id": "sanhok-r-2",
      "type": "road",
      "u": 0.418,
      "v": 0.9219
    },
    {
      "id": "sanhok-r-3",
      "type": "road",
      "u": 0.375,
      "v": 0.3086
    },
    {
      "id": "sanhok-r-4",
      "type": "road",
      "u": 0.1602,
      "v": 0.4922
    },
    {
      "id": "sanhok-r-5",
      "type": "road",
      "u": 0.6602,
      "v": 0.832
    },
    {
      "id": "sanhok-r-6",
      "type": "road",
      "u": 0.6914,
      "v": 0.6289
    },
    {
      "id": "sanhok-r-7",
      "type": "road",
      "u": 0.8086,
      "v": 0.8438
    },
    {
      "id": "sanhok-r-8",
      "type": "road",
      "u": 0.5977,
      "v": 0.7813
    },
    {
      "id": "sanhok-r-9",
      "type": "road",
      "u": 0.4141,
      "v": 0.4844
    },
    {
      "id": "sanhok-r-10",
      "type": "road",
      "u": 0.8047,
      "v": 0.5938
    },
    {
      "id": "sanhok-r-11",
      "type": "road",
      "u": 0.2266,
      "v": 0.5508
    },
    {
      "id": "sanhok-r-12",
      "type": "road",
      "u": 0.4141,
      "v": 0.375
    },
    {
      "id": "sanhok-r-13",
      "type": "road",
      "u": 0.2422,
      "v": 0.6914
    },
    {
      "id": "sanhok-b-0",
      "type": "boat",
      "u": 0.8672,
      "v": 0.2305
    },
    {
      "id": "sanhok-b-1",
      "type": "boat",
      "u": 0.6602,
      "v": 0.1016
    },
    {
      "id": "sanhok-b-2",
      "type": "boat",
      "u": 0.9492,
      "v": 0.4414
    },
    {
      "id": "sanhok-b-3",
      "type": "boat",
      "u": 0.6563,
      "v": 0.8594
    },
    {
      "id": "sanhok-b-4",
      "type": "boat",
      "u": 0.4219,
      "v": 0.3828
    },
    {
      "id": "sanhok-b-5",
      "type": "boat",
      "u": 0.2227,
      "v": 0.8164
    },
    {
      "id": "sanhok-b-6",
      "type": "boat",
      "u": 0.1719,
      "v": 0.6914
    },
    {
      "id": "sanhok-b-7",
      "type": "boat",
      "u": 0.8047,
      "v": 0.8906
    },
    {
      "id": "sanhok-b-8",
      "type": "boat",
      "u": 0.4297,
      "v": 0.9414
    },
    {
      "id": "sanhok-b-9",
      "type": "boat",
      "u": 0.8711,
      "v": 0.7266
    },
    {
      "id": "sanhok-b-10",
      "type": "boat",
      "u": 0.4531,
      "v": 0.1797
    },
    {
      "id": "sanhok-b-11",
      "type": "boat",
      "u": 0.8867,
      "v": 0.6094
    }
  ],
  "vikendi": [
    {
      "id": "vikendi-g-0",
      "type": "garage",
      "u": 0.65,
      "v": 0.52,
      "label": "Villa Road"
    },
    {
      "id": "vikendi-g-1",
      "type": "garage",
      "u": 0.48,
      "v": 0.65,
      "label": "Castle"
    },
    {
      "id": "vikendi-g-2",
      "type": "garage",
      "u": 0.73,
      "v": 0.13,
      "label": "Cosmodrome"
    },
    {
      "id": "vikendi-g-3",
      "type": "garage",
      "u": 0.34,
      "v": 0.58,
      "label": "Dinoland"
    },
    {
      "id": "vikendi-g-4",
      "type": "garage",
      "u": 0.23,
      "v": 0.39,
      "label": "Goroka"
    },
    {
      "id": "vikendi-g-5",
      "type": "garage",
      "u": 0.67,
      "v": 0.39,
      "label": "Volnova"
    },
    {
      "id": "vikendi-g-6",
      "type": "garage",
      "u": 0.18,
      "v": 0.57,
      "label": "Dobro Mesto"
    },
    {
      "id": "vikendi-g-7",
      "type": "garage",
      "u": 0.21,
      "v": 0.69,
      "label": "Winery"
    },
    {
      "id": "vikendi-g-8",
      "type": "garage",
      "u": 0.84,
      "v": 0.44,
      "label": "Trevno"
    },
    {
      "id": "vikendi-r-0",
      "type": "road",
      "u": 0.875,
      "v": 0.9492
    },
    {
      "id": "vikendi-r-1",
      "type": "road",
      "u": 0.8398,
      "v": 0.5938
    },
    {
      "id": "vikendi-r-2",
      "type": "road",
      "u": 0.2109,
      "v": 0.207
    },
    {
      "id": "vikendi-r-3",
      "type": "road",
      "u": 0.9492,
      "v": 0.9609
    },
    {
      "id": "vikendi-r-4",
      "type": "road",
      "u": 0.3281,
      "v": 0.1953
    },
    {
      "id": "vikendi-r-5",
      "type": "road",
      "u": 0.6133,
      "v": 0.4102
    },
    {
      "id": "vikendi-r-6",
      "type": "road",
      "u": 0.6719,
      "v": 0.457
    },
    {
      "id": "vikendi-r-7",
      "type": "road",
      "u": 0.7383,
      "v": 0.8203
    },
    {
      "id": "vikendi-r-8",
      "type": "road",
      "u": 0.1016,
      "v": 0.6719
    },
    {
      "id": "vikendi-r-9",
      "type": "road",
      "u": 0.5859,
      "v": 0.4766
    },
    {
      "id": "vikendi-r-10",
      "type": "road",
      "u": 0.2305,
      "v": 0.8711
    },
    {
      "id": "vikendi-r-11",
      "type": "road",
      "u": 0.2891,
      "v": 0.625
    },
    {
      "id": "vikendi-r-12",
      "type": "road",
      "u": 0.6914,
      "v": 0.5664
    },
    {
      "id": "vikendi-r-13",
      "type": "road",
      "u": 0.6289,
      "v": 0.1836
    },
    {
      "id": "vikendi-r-14",
      "type": "road",
      "u": 0.2109,
      "v": 0.4844
    },
    {
      "id": "vikendi-r-15",
      "type": "road",
      "u": 0.793,
      "v": 0.7461
    },
    {
      "id": "vikendi-r-16",
      "type": "road",
      "u": 0.4492,
      "v": 0.8281
    },
    {
      "id": "vikendi-r-17",
      "type": "road",
      "u": 0.375,
      "v": 0.3789
    },
    {
      "id": "vikendi-r-18",
      "type": "road",
      "u": 0.2813,
      "v": 0.8008
    },
    {
      "id": "vikendi-r-19",
      "type": "road",
      "u": 0.293,
      "v": 0.5273
    },
    {
      "id": "vikendi-r-20",
      "type": "road",
      "u": 0.4141,
      "v": 0.3281
    },
    {
      "id": "vikendi-r-21",
      "type": "road",
      "u": 0.082,
      "v": 0.4531
    },
    {
      "id": "vikendi-r-22",
      "type": "road",
      "u": 0.5469,
      "v": 0.5625
    },
    {
      "id": "vikendi-r-23",
      "type": "road",
      "u": 0.3789,
      "v": 0.8711
    },
    {
      "id": "vikendi-r-24",
      "type": "road",
      "u": 0.4883,
      "v": 0.582
    },
    {
      "id": "vikendi-r-25",
      "type": "road",
      "u": 0.668,
      "v": 0.707
    },
    {
      "id": "vikendi-r-26",
      "type": "road",
      "u": 0.7813,
      "v": 0.3398
    },
    {
      "id": "vikendi-r-27",
      "type": "road",
      "u": 0.1172,
      "v": 0.7305
    },
    {
      "id": "vikendi-r-28",
      "type": "road",
      "u": 0.3281,
      "v": 0.1016
    },
    {
      "id": "vikendi-r-29",
      "type": "road",
      "u": 0.5938,
      "v": 0.6992
    },
    {
      "id": "vikendi-r-30",
      "type": "road",
      "u": 0.8516,
      "v": 0.3672
    },
    {
      "id": "vikendi-r-31",
      "type": "road",
      "u": 0.125,
      "v": 0.207
    },
    {
      "id": "vikendi-r-32",
      "type": "road",
      "u": 0.9023,
      "v": 0.5469
    },
    {
      "id": "vikendi-r-33",
      "type": "road",
      "u": 0.7383,
      "v": 0.6953
    },
    {
      "id": "vikendi-r-34",
      "type": "road",
      "u": 0.1484,
      "v": 0.3672
    },
    {
      "id": "vikendi-r-35",
      "type": "road",
      "u": 0.0625,
      "v": 0.0664
    },
    {
      "id": "vikendi-r-36",
      "type": "road",
      "u": 0.4844,
      "v": 0.4922
    },
    {
      "id": "vikendi-r-37",
      "type": "road",
      "u": 0.8945,
      "v": 0.3047
    },
    {
      "id": "vikendi-r-38",
      "type": "road",
      "u": 0.7422,
      "v": 0.2266
    },
    {
      "id": "vikendi-r-39",
      "type": "road",
      "u": 0.7344,
      "v": 0.5234
    },
    {
      "id": "vikendi-r-40",
      "type": "road",
      "u": 0.5547,
      "v": 0.0859
    },
    {
      "id": "vikendi-r-41",
      "type": "road",
      "u": 0.1367,
      "v": 0.5078
    },
    {
      "id": "vikendi-r-42",
      "type": "road",
      "u": 0.3711,
      "v": 0.7188
    },
    {
      "id": "vikendi-r-43",
      "type": "road",
      "u": 0.1563,
      "v": 0.2617
    },
    {
      "id": "vikendi-r-44",
      "type": "road",
      "u": 0.4336,
      "v": 0.7578
    },
    {
      "id": "vikendi-r-45",
      "type": "road",
      "u": 0.9297,
      "v": 0.8906
    },
    {
      "id": "vikendi-r-46",
      "type": "road",
      "u": 0.7969,
      "v": 0.1875
    },
    {
      "id": "vikendi-r-47",
      "type": "road",
      "u": 0.6016,
      "v": 0.8438
    },
    {
      "id": "vikendi-r-48",
      "type": "road",
      "u": 0.8047,
      "v": 0.4883
    },
    {
      "id": "vikendi-r-49",
      "type": "road",
      "u": 0.4375,
      "v": 0.4375
    },
    {
      "id": "vikendi-r-50",
      "type": "road",
      "u": 0.6211,
      "v": 0.5938
    },
    {
      "id": "vikendi-r-51",
      "type": "road",
      "u": 0.7148,
      "v": 0.3359
    },
    {
      "id": "vikendi-r-52",
      "type": "road",
      "u": 0.8438,
      "v": 0.2344
    },
    {
      "id": "vikendi-r-53",
      "type": "road",
      "u": 0.4219,
      "v": 0.5547
    },
    {
      "id": "vikendi-r-54",
      "type": "road",
      "u": 0.1953,
      "v": 0.3242
    },
    {
      "id": "vikendi-r-55",
      "type": "road",
      "u": 0.793,
      "v": 0.1172
    },
    {
      "id": "vikendi-b-0",
      "type": "boat",
      "u": 0.8008,
      "v": 0.875
    },
    {
      "id": "vikendi-b-1",
      "type": "boat",
      "u": 0.9414,
      "v": 0.8711
    },
    {
      "id": "vikendi-b-2",
      "type": "boat",
      "u": 0.25,
      "v": 0.1094
    },
    {
      "id": "vikendi-b-3",
      "type": "boat",
      "u": 0.8164,
      "v": 0.1133
    },
    {
      "id": "vikendi-b-4",
      "type": "boat",
      "u": 0.8945,
      "v": 0.668
    },
    {
      "id": "vikendi-b-5",
      "type": "boat",
      "u": 0.1055,
      "v": 0.7656
    },
    {
      "id": "vikendi-b-6",
      "type": "boat",
      "u": 0.1992,
      "v": 0.8906
    },
    {
      "id": "vikendi-b-7",
      "type": "boat",
      "u": 0.1328,
      "v": 0.1484
    },
    {
      "id": "vikendi-b-8",
      "type": "boat",
      "u": 0.1055,
      "v": 0.3867
    },
    {
      "id": "vikendi-b-9",
      "type": "boat",
      "u": 0.6758,
      "v": 0.9141
    },
    {
      "id": "vikendi-b-10",
      "type": "boat",
      "u": 0.9141,
      "v": 0.3672
    },
    {
      "id": "vikendi-b-11",
      "type": "boat",
      "u": 0.3203,
      "v": 0.9531
    }
  ],
  "rondo": [
    {
      "id": "rondo-g-0",
      "type": "garage",
      "u": 0.87,
      "v": 0.69,
      "label": "Jadena City"
    },
    {
      "id": "rondo-g-1",
      "type": "garage",
      "u": 0.2,
      "v": 0.44,
      "label": "Jao Tin"
    },
    {
      "id": "rondo-g-2",
      "type": "garage",
      "u": 0.35,
      "v": 0.3,
      "label": "Stadium"
    },
    {
      "id": "rondo-g-3",
      "type": "garage",
      "u": 0.55,
      "v": 0.43,
      "label": "Test Track"
    },
    {
      "id": "rondo-g-4",
      "type": "garage",
      "u": 0.6,
      "v": 0.45,
      "label": "Neox Factory"
    },
    {
      "id": "rondo-g-5",
      "type": "garage",
      "u": 0.39,
      "v": 0.54,
      "label": "Yu Lin"
    },
    {
      "id": "rondo-g-6",
      "type": "garage",
      "u": 0.34,
      "v": 0.82,
      "label": "Rin Jiang"
    },
    {
      "id": "rondo-g-7",
      "type": "garage",
      "u": 0.46,
      "v": 0.75,
      "label": "Hung Shan"
    },
    {
      "id": "rondo-g-8",
      "type": "garage",
      "u": 0.62,
      "v": 0.85,
      "label": "Tin Long Garden"
    },
    {
      "id": "rondo-g-9",
      "type": "garage",
      "u": 0.79,
      "v": 0.41,
      "label": "Mey Ran"
    },
    {
      "id": "rondo-g-10",
      "type": "garage",
      "u": 0.84,
      "v": 0.17,
      "label": "Hemay Town"
    },
    {
      "id": "rondo-g-11",
      "type": "garage",
      "u": 0.71,
      "v": 0.18,
      "label": "Mu Ho Pan"
    },
    {
      "id": "rondo-r-0",
      "type": "road",
      "u": 0.4883,
      "v": 0.2813
    },
    {
      "id": "rondo-r-1",
      "type": "road",
      "u": 0.8867,
      "v": 0.7695
    },
    {
      "id": "rondo-r-2",
      "type": "road",
      "u": 0.6797,
      "v": 0.2813
    },
    {
      "id": "rondo-r-3",
      "type": "road",
      "u": 0.875,
      "v": 0.5977
    },
    {
      "id": "rondo-r-4",
      "type": "road",
      "u": 0.0938,
      "v": 0.6719
    },
    {
      "id": "rondo-r-5",
      "type": "road",
      "u": 0.1172,
      "v": 0.6172
    },
    {
      "id": "rondo-r-6",
      "type": "road",
      "u": 0.543,
      "v": 0.8008
    },
    {
      "id": "rondo-r-7",
      "type": "road",
      "u": 0.9141,
      "v": 0.832
    },
    {
      "id": "rondo-r-8",
      "type": "road",
      "u": 0.2813,
      "v": 0.0742
    },
    {
      "id": "rondo-r-9",
      "type": "road",
      "u": 0.2109,
      "v": 0.0508
    },
    {
      "id": "rondo-r-10",
      "type": "road",
      "u": 0.8555,
      "v": 0.4102
    },
    {
      "id": "rondo-r-11",
      "type": "road",
      "u": 0.9141,
      "v": 0.4141
    },
    {
      "id": "rondo-r-12",
      "type": "road",
      "u": 0.918,
      "v": 0.2031
    },
    {
      "id": "rondo-r-13",
      "type": "road",
      "u": 0.9336,
      "v": 0.7148
    },
    {
      "id": "rondo-r-14",
      "type": "road",
      "u": 0.1719,
      "v": 0.7148
    },
    {
      "id": "rondo-r-15",
      "type": "road",
      "u": 0.0938,
      "v": 0.3125
    },
    {
      "id": "rondo-b-0",
      "type": "boat",
      "u": 0.9336,
      "v": 0.7852
    },
    {
      "id": "rondo-b-1",
      "type": "boat",
      "u": 0.9102,
      "v": 0.9375
    },
    {
      "id": "rondo-b-2",
      "type": "boat",
      "u": 0.793,
      "v": 0.7344
    },
    {
      "id": "rondo-b-3",
      "type": "boat",
      "u": 0.3828,
      "v": 0.9375
    },
    {
      "id": "rondo-b-4",
      "type": "boat",
      "u": 0.2813,
      "v": 0.8281
    },
    {
      "id": "rondo-b-5",
      "type": "boat",
      "u": 0.75,
      "v": 0.6289
    },
    {
      "id": "rondo-b-6",
      "type": "boat",
      "u": 0.8359,
      "v": 0.0547
    },
    {
      "id": "rondo-b-7",
      "type": "boat",
      "u": 0.3438,
      "v": 0.6914
    }
  ]
};
