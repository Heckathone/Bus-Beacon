import type { BusRoute, BusStop, MatchedBus } from '../types/transit';

export const KOLKATA_STOPS: BusStop[] = [
  {
    "id": "howrah-station",
    "name": "Howrah Station",
    "shortName": "Howrah",
    "area": "Central Rail Terminal",
    "coords": [
      22.583048,
      88.340728
    ],
    "coordsVerified": true,
    "coordSource": "OpenStreetMap Nominatim"
  },
  {
    "id": "howrah-maidan",
    "name": "Howrah Maidan",
    "shortName": "Howrah Maidan",
    "area": "Howrah Terminus",
    "coords": [
      22.583874,
      88.334025
    ],
    "coordsVerified": true,
    "coordSource": "OpenStreetMap Nominatim"
  },
  {
    "id": "howrah-bridge-east",
    "name": "Howrah Bridge East",
    "shortName": "Howrah Bridge",
    "area": "River Crossing East",
    "coords": [
      22.585053,
      88.346976
    ],
    "coordsVerified": true,
    "coordSource": "OpenStreetMap Nominatim"
  },
  {
    "id": "bbd-bag",
    "name": "B.B.D. Bag (Dalhousie)",
    "shortName": "B.B.D. Bag",
    "area": "Central Administrative Hub",
    "coords": [
      22.57404,
      88.347755
    ],
    "coordsVerified": true,
    "coordSource": "OpenStreetMap Nominatim"
  },
  {
    "id": "esplanade",
    "name": "Esplanade (Dharmatala)",
    "shortName": "Esplanade",
    "area": "Central Transit Hub",
    "coords": [
      22.563292,
      88.350357
    ],
    "coordsVerified": true,
    "coordSource": "OpenStreetMap Nominatim"
  },
  {
    "id": "park-street",
    "name": "Park Street",
    "shortName": "Park Street",
    "area": "Central Kolkata",
    "coords": [
      22.555159,
      88.350117
    ],
    "coordsVerified": true,
    "coordSource": "OpenStreetMap Nominatim"
  },
  {
    "id": "rabindra-sadan",
    "name": "Rabindra Sadan",
    "shortName": "Rabindra Sadan",
    "area": "Cultural & Metro Corridor",
    "coords": [
      22.54149,
      88.347349
    ],
    "coordsVerified": true,
    "coordSource": "OpenStreetMap Nominatim"
  },
  {
    "id": "exide",
    "name": "Exide Crossing",
    "shortName": "Exide",
    "area": "Chowringhee / AJC Bose Rd",
    "coords": [
      22.542611,
      88.347891
    ],
    "coordsVerified": true,
    "coordSource": "OpenStreetMap Nominatim"
  },
  {
    "id": "elgin",
    "name": "Elgin Road",
    "shortName": "Elgin",
    "area": "Bhowanipore",
    "coords": [
      22.537803,
      88.351573
    ],
    "coordsVerified": true,
    "coordSource": "OpenStreetMap Nominatim"
  },
  {
    "id": "hazra",
    "name": "Hazra More",
    "shortName": "Hazra",
    "area": "South Kolkata Junction",
    "coords": [
      22.522723,
      88.349924
    ],
    "coordsVerified": true,
    "coordSource": "OpenStreetMap Nominatim"
  },
  {
    "id": "rashbehari",
    "name": "Rashbehari Avenue",
    "shortName": "Rashbehari",
    "area": "South Kolkata Corridor",
    "coords": [
      22.521221,
      88.370305
    ],
    "coordsVerified": true,
    "coordSource": "OpenStreetMap Nominatim"
  },
  {
    "id": "tollygunge-phari",
    "name": "Tollygunge Phari",
    "shortName": "Tollygunge Phari",
    "area": "Tollygunge",
    "coords": [
      22.498636,
      88.345391
    ],
    "coordsVerified": true,
    "coordSource": "OpenStreetMap Nominatim"
  },
  {
    "id": "tollygunge-tram-depot",
    "name": "Tollygunge Tram Depot",
    "shortName": "Tollygunge Depot",
    "area": "WBTC Tram Depot",
    "coords": [
      22.493976,
      88.346172
    ],
    "coordsVerified": true,
    "coordSource": "OpenStreetMap Nominatim"
  },
  {
    "id": "kudghat",
    "name": "Kudghat (Kundghat)",
    "shortName": "Kudghat",
    "area": "South Kolkata Terminal",
    "coords": [
      22.481371,
      88.345816
    ],
    "coordsVerified": true,
    "coordSource": "OpenStreetMap Nominatim"
  },
  {
    "id": "jadavpur-ps",
    "name": "Jadavpur P.S.",
    "shortName": "Jadavpur P.S.",
    "area": "Jadavpur",
    "coords": [
      22.502768,
      88.367729
    ],
    "coordsVerified": true,
    "coordSource": "OpenStreetMap Nominatim"
  },
  {
    "id": "jadavpur",
    "name": "Jadavpur (8B)",
    "shortName": "Jadavpur",
    "area": "Jadavpur Terminal",
    "coords": [
      22.495654,
      88.370612
    ],
    "coordsVerified": true,
    "coordSource": "OpenStreetMap Nominatim"
  },
  {
    "id": "prince-anwar-shah",
    "name": "Prince Anwar Shah Road",
    "shortName": "P.A. Shah Rd",
    "area": "South City Corridor",
    "coords": [
      22.502175,
      88.36249
    ],
    "coordsVerified": true,
    "coordSource": "OpenStreetMap Nominatim"
  },
  {
    "id": "dhakuria",
    "name": "Dhakuria",
    "shortName": "Dhakuria",
    "area": "South Kolkata",
    "coords": [
      22.509107,
      88.371131
    ],
    "coordsVerified": true,
    "coordSource": "OpenStreetMap Nominatim"
  },
  {
    "id": "golpark",
    "name": "Golpark",
    "shortName": "Golpark",
    "area": "Gariahat / Southern Ave",
    "coords": [
      22.513432,
      88.401745
    ],
    "coordsVerified": true,
    "coordSource": "OpenStreetMap Nominatim"
  },
  {
    "id": "gariahat",
    "name": "Gariahat",
    "shortName": "Gariahat",
    "area": "South Commercial Hub",
    "coords": [
      22.519779,
      88.36543
    ],
    "coordsVerified": true,
    "coordSource": "OpenStreetMap Nominatim"
  },
  {
    "id": "baghajatin",
    "name": "Baghajatin",
    "shortName": "Baghajatin",
    "area": "South Suburban Corridor",
    "coords": [
      22.482739,
      88.386671
    ],
    "coordsVerified": true,
    "coordSource": "OpenStreetMap Nominatim"
  },
  {
    "id": "garia",
    "name": "Garia",
    "shortName": "Garia",
    "area": "Southern Terminal",
    "coords": [
      22.472658,
      88.397751
    ],
    "coordsVerified": true,
    "coordSource": "OpenStreetMap Nominatim"
  },
  {
    "id": "parnasree",
    "name": "Parnasree",
    "shortName": "Parnasree",
    "area": "Behala West Terminal",
    "coords": [
      22.510188,
      88.306175
    ],
    "coordsVerified": true,
    "coordSource": "OpenStreetMap Nominatim"
  },
  {
    "id": "taratala",
    "name": "Taratala Crossing",
    "shortName": "Taratala",
    "area": "Diamond Harbour Rd",
    "coords": [
      22.507686,
      88.320384
    ],
    "coordsVerified": true,
    "coordSource": "OpenStreetMap Nominatim"
  },
  {
    "id": "mominpur",
    "name": "Mominpur",
    "shortName": "Mominpur",
    "area": "South-West Junction",
    "coords": [
      22.524588,
      88.321875
    ],
    "coordsVerified": true,
    "coordSource": "OpenStreetMap Nominatim"
  },
  {
    "id": "khidirpur",
    "name": "Khidirpur",
    "shortName": "Khidirpur",
    "area": "Port & Dock Corridor",
    "coords": [
      22.537618,
      88.315821
    ],
    "coordsVerified": true,
    "coordSource": "OpenStreetMap Nominatim"
  },
  {
    "id": "hastings",
    "name": "Hastings",
    "shortName": "Hastings",
    "area": "Maidan West",
    "coords": [
      22.548978,
      88.328013
    ],
    "coordsVerified": true,
    "coordSource": "OpenStreetMap Nominatim"
  },
  {
    "id": "pts",
    "name": "P.T.S.",
    "shortName": "P.T.S.",
    "area": "Maidan / Vidyasagar Setu",
    "coords": [
      22.550349,
      88.345713
    ],
    "coordsVerified": true,
    "coordSource": "OpenStreetMap Nominatim"
  },
  {
    "id": "joka",
    "name": "Joka",
    "shortName": "Joka",
    "area": "Diamond Harbour Rd South",
    "coords": [
      22.45335,
      88.30252
    ],
    "coordsVerified": true,
    "coordSource": "OpenStreetMap Nominatim"
  },
  {
    "id": "thakurpukur",
    "name": "Thakurpukur",
    "shortName": "Thakurpukur",
    "area": "Diamond Harbour Rd",
    "coords": [
      22.464368,
      88.307532
    ],
    "coordsVerified": true,
    "coordSource": "OpenStreetMap Nominatim"
  },
  {
    "id": "behala",
    "name": "Behala",
    "shortName": "Behala",
    "area": "Behala Corridor",
    "coords": [
      22.501572,
      88.320943
    ],
    "coordsVerified": true,
    "coordSource": "OpenStreetMap Nominatim"
  },
  {
    "id": "alipore-zoo",
    "name": "Alipore Zoo",
    "shortName": "Alipore Zoo",
    "area": "Alipore",
    "coords": [
      22.53659,
      88.332112
    ],
    "coordsVerified": true,
    "coordSource": "OpenStreetMap Nominatim"
  },
  {
    "id": "newtown-sapoorji",
    "name": "New Town (Sapoorji)",
    "shortName": "Sapoorji",
    "area": "New Town Action Area III",
    "coords": [
      22.566963,
      88.513828
    ],
    "coordsVerified": true,
    "coordSource": "OpenStreetMap Nominatim"
  },
  {
    "id": "narkel-bagan",
    "name": "Narkel Bagan",
    "shortName": "Narkel Bagan",
    "area": "New Town Action Area I",
    "coords": [
      22.578575,
      88.47167
    ],
    "coordsVerified": true,
    "coordSource": "OpenStreetMap Nominatim"
  },
  {
    "id": "newtown",
    "name": "New Town",
    "shortName": "New Town",
    "area": "Smart City Corridor",
    "coords": [
      22.588283,
      88.473448
    ],
    "coordsVerified": true,
    "coordSource": "OpenStreetMap Nominatim"
  },
  {
    "id": "sdf",
    "name": "SDF (Salt Lake Sector V)",
    "shortName": "SDF / Sec V",
    "area": "Salt Lake IT Hub",
    "coords": [
      22.56888,
      88.431054
    ],
    "coordsVerified": true,
    "coordSource": "OpenStreetMap Nominatim"
  },
  {
    "id": "chingrighata",
    "name": "Chingrighata",
    "shortName": "Chingrighata",
    "area": "EM Bypass Junction",
    "coords": [
      22.558022,
      88.411317
    ],
    "coordsVerified": true,
    "coordSource": "OpenStreetMap Nominatim"
  },
  {
    "id": "science-city",
    "name": "Science City",
    "shortName": "Science City",
    "area": "EM Bypass",
    "coords": [
      22.54006,
      88.395847
    ],
    "coordsVerified": true,
    "coordSource": "OpenStreetMap Nominatim"
  },
  {
    "id": "topsia",
    "name": "Topsia",
    "shortName": "Topsia",
    "area": "EM Bypass / Topsia Xing",
    "coords": [
      22.532999,
      88.396419
    ],
    "coordsVerified": true,
    "coordSource": "OpenStreetMap Nominatim"
  },
  {
    "id": "airport-gate-1",
    "name": "Airport Gate No. 1",
    "shortName": "Airport Gate 1",
    "area": "NSCBI Airport",
    "coords": [
      22.656462,
      88.446725
    ],
    "coordsVerified": true,
    "coordSource": "OpenStreetMap Nominatim"
  },
  {
    "id": "kaikhali",
    "name": "Kaikhali / Haldiram",
    "shortName": "Kaikhali",
    "area": "VIP Road",
    "coords": [
      22.634421,
      88.434617
    ],
    "coordsVerified": true,
    "coordSource": "OpenStreetMap Nominatim"
  },
  {
    "id": "baguiati",
    "name": "Baguiati",
    "shortName": "Baguiati",
    "area": "VIP Road",
    "coords": [
      22.609668,
      88.427683
    ],
    "coordsVerified": true,
    "coordSource": "OpenStreetMap Nominatim"
  },
  {
    "id": "lake-town",
    "name": "Lake Town Crossing",
    "shortName": "Lake Town",
    "area": "VIP Road",
    "coords": [
      22.605728,
      88.402961
    ],
    "coordsVerified": true,
    "coordSource": "OpenStreetMap Nominatim"
  },
  {
    "id": "ultadanga",
    "name": "Ultadanga (HUDCO)",
    "shortName": "Ultadanga",
    "area": "VIP Road / EM Bypass",
    "coords": [
      22.596128,
      88.385283
    ],
    "coordsVerified": true,
    "coordSource": "OpenStreetMap Nominatim"
  },
  {
    "id": "kankurgachi",
    "name": "Kankurgachi",
    "shortName": "Kankurgachi",
    "area": "North-East Kolkata",
    "coords": [
      22.580257,
      88.390137
    ],
    "coordsVerified": true,
    "coordSource": "OpenStreetMap Nominatim"
  },
  {
    "id": "manicktala",
    "name": "Manicktala",
    "shortName": "Manicktala",
    "area": "North Kolkata",
    "coords": [
      22.581427,
      88.392786
    ],
    "coordsVerified": true,
    "coordSource": "OpenStreetMap Nominatim"
  },
  {
    "id": "girish-park",
    "name": "Girish Park",
    "shortName": "Girish Park",
    "area": "Central Avenue",
    "coords": [
      22.587145,
      88.362942
    ],
    "coordsVerified": true,
    "coordSource": "OpenStreetMap Nominatim"
  },
  {
    "id": "mg-road",
    "name": "M.G. Road Crossing",
    "shortName": "M.G. Road",
    "area": "Central Kolkata",
    "coords": [
      22.580921,
      88.361327
    ],
    "coordsVerified": true,
    "coordSource": "OpenStreetMap Nominatim"
  },
  {
    "id": "barabazar",
    "name": "Burrabazar",
    "shortName": "Burrabazar",
    "area": "Central Commercial Hub",
    "coords": [
      22.581991,
      88.354169
    ],
    "coordsVerified": true,
    "coordSource": "OpenStreetMap Nominatim"
  },
  {
    "id": "shyambazar",
    "name": "Shyambazar",
    "shortName": "Shyambazar",
    "area": "North Kolkata 5-Point",
    "coords": [
      22.601335,
      88.372497
    ],
    "coordsVerified": true,
    "coordSource": "OpenStreetMap Nominatim"
  },
  {
    "id": "nager-bazar",
    "name": "Nager Bazar",
    "shortName": "Nager Bazar",
    "area": "Dum Dum",
    "coords": [
      22.622809,
      88.414126
    ],
    "coordsVerified": true,
    "coordSource": "OpenStreetMap Nominatim"
  },
  {
    "id": "barasat",
    "name": "Barasat",
    "shortName": "Barasat",
    "area": "North 24 Parganas Terminal",
    "coords": [
      22.719107,
      88.482623
    ],
    "coordsVerified": true,
    "coordSource": "OpenStreetMap Nominatim"
  },
  {
    "id": "madhyamgram",
    "name": "Madhyamgram Chowrasta",
    "shortName": "Madhyamgram",
    "area": "Jessore Road",
    "coords": [
      22.694784,
      88.453018
    ],
    "coordsVerified": true,
    "coordSource": "OpenStreetMap Nominatim"
  },
  {
    "id": "birati",
    "name": "Birati More",
    "shortName": "Birati",
    "area": "Jessore Road",
    "coords": [
      22.663212,
      88.427127
    ],
    "coordsVerified": true,
    "coordSource": "OpenStreetMap Nominatim"
  },
  {
    "id": "lalbazar",
    "name": "Lalbazar",
    "shortName": "Lalbazar",
    "area": "B.B.D. Bag East",
    "coords": [
      22.572361,
      88.352126
    ],
    "coordsVerified": true,
    "coordSource": "OpenStreetMap Nominatim"
  }
];

export const STOP_BY_ID: Record<string, BusStop> = Object.fromEntries(
  KOLKATA_STOPS.map((stop) => [stop.id, stop])
);

export const KOLKATA_ROUTES: BusRoute[] = [
  {
    "id": "wbtc-ac-1",
    "busNumber": "AC-1",
    "name": "Jadavpore — Howrah",
    "category": "AC",
    "operator": "West Bengal Transport Corporation (WBTC)",
    "originTerminal": "Jadavpore",
    "destinationTerminal": "Howrah",
    "direction": "Bidirectional (Published Register)",
    "depot": "Unverified (not listed in WBTC intra-city register)",
    "operatingStatus": "published_in_register",
    "liveStatusVerified": false,
    "sourceUrl": "https://wbtconline.in/assets/pdf/INTRA_CITY_RTS_Latest-small.pdf",
    "verifiedDate": "2026-12-13",
    "fareInr": null,
    "occupancy": null,
    "occupancyPercent": null,
    "vehicleReg": null,
    "stopIds": [
      "jadavpur-ps",
      "prince-anwar-shah",
      "tollygunge-phari",
      "hazra",
      "elgin",
      "esplanade",
      "howrah-station"
    ],
    "initialProgress": 0.15,
    "speedPerTick": 0.015,
    "baseEtaMinutes": 5,
    "nextHeadwayMinutes": 15,
    "secondarySourceUrl": "https://transport.wb.gov.in/order-002-126-wbtc-dated-26-05-2020-wbtc-city-route-buses-cstc-routes/",
    "verificationStatus": "verified_in_wbtc_register",
    "officialStopSequence": [
      "Prince A. Saha Road",
      "Tollygunge Phari",
      "Hazra",
      "Elgin",
      "Esplanade"
    ],
    "routeDataNote": "Official stop sequence transcribed from WBTC register; map uses only coordinate-backed stops already present in the project."
  },
  {
    "id": "wbtc-ac-2",
    "busNumber": "AC-2",
    "name": "Barasat — Howrah Station",
    "category": "AC",
    "operator": "West Bengal Transport Corporation (WBTC)",
    "originTerminal": "Barasat",
    "destinationTerminal": "Howrah Station",
    "direction": "Bidirectional (Published Register)",
    "depot": "Unverified (not listed in WBTC intra-city register)",
    "operatingStatus": "published_in_register",
    "liveStatusVerified": false,
    "sourceUrl": "https://wbtconline.in/assets/pdf/INTRA_CITY_RTS_Latest-small.pdf",
    "verifiedDate": "2026-12-13",
    "fareInr": null,
    "occupancy": null,
    "occupancyPercent": null,
    "vehicleReg": null,
    "stopIds": [
      "barasat",
      "madhyamgram",
      "birati",
      "airport-gate-1",
      "kaikhali",
      "baguiati",
      "lake-town",
      "ultadanga",
      "kankurgachi",
      "manicktala",
      "girish-park",
      "mg-road",
      "howrah-bridge-east",
      "howrah-station"
    ],
    "initialProgress": 0.25,
    "speedPerTick": 0.011,
    "baseEtaMinutes": 6,
    "nextHeadwayMinutes": 15,
    "secondarySourceUrl": "https://transport.wb.gov.in/order-002-126-wbtc-dated-26-05-2020-wbtc-city-route-buses-cstc-routes/",
    "verificationStatus": "verified_in_wbtc_register",
    "officialStopSequence": [
      "Hridaypur",
      "Madhyamgram Chowrasta Xing",
      "Doltala",
      "New Barrackpur B.T. College",
      "Michael Nagar",
      "Bankra More",
      "Birati More",
      "Airport Gate No. 1",
      "Kaikhali / Haldiram",
      "Teghoria / Kestopur / Baguiati",
      "Bangur / Dum Dum Park",
      "Lake Town Crossing",
      "HUDCO / Ultadanga",
      "Kankurgachi",
      "Manicktala",
      "Girish Park / C.R. Avenue Xing",
      "M.G. Road Xing",
      "Satyanarayan Park",
      "Howrah Bridge East"
    ],
    "routeDataNote": "Official stop sequence transcribed from WBTC register; map uses only coordinate-backed stops already present in the project."
  },
  {
    "id": "wbtc-ac-4",
    "busNumber": "AC-4",
    "name": "Parnasree — Howrah",
    "category": "AC",
    "operator": "West Bengal Transport Corporation (WBTC)",
    "originTerminal": "Parnasree",
    "destinationTerminal": "Howrah",
    "direction": "Bidirectional (Published Register)",
    "depot": "Unverified (not listed in WBTC intra-city register)",
    "operatingStatus": "published_in_register",
    "liveStatusVerified": false,
    "sourceUrl": "https://wbtconline.in/assets/pdf/INTRA_CITY_RTS_Latest-small.pdf",
    "verifiedDate": "2026-12-13",
    "fareInr": null,
    "occupancy": null,
    "occupancyPercent": null,
    "vehicleReg": null,
    "stopIds": [
      "parnasree",
      "taratala",
      "mominpur",
      "khidirpur",
      "hastings",
      "pts",
      "rabindra-sadan",
      "park-street",
      "esplanade",
      "bbd-bag",
      "howrah-station"
    ],
    "initialProgress": 0.2,
    "speedPerTick": 0.013,
    "baseEtaMinutes": 5,
    "nextHeadwayMinutes": 15,
    "secondarySourceUrl": "https://transport.wb.gov.in/order-002-126-wbtc-dated-26-05-2020-wbtc-city-route-buses-cstc-routes/",
    "verificationStatus": "verified_in_wbtc_register",
    "officialStopSequence": [
      "Taratala Xing",
      "Mominpur",
      "Khiddirpur",
      "Hastings",
      "PTS",
      "Rabindra Sadan",
      "Park Street",
      "Esplanade",
      "B.B.D. Bag",
      "Howrah Bridge South"
    ],
    "routeDataNote": "Official stop sequence transcribed from WBTC register; map uses only coordinate-backed stops already present in the project."
  },
  {
    "id": "wbtc-ac-5",
    "busNumber": "AC-5",
    "name": "Garia — Howrah",
    "category": "AC",
    "operator": "West Bengal Transport Corporation (WBTC)",
    "originTerminal": "Garia",
    "destinationTerminal": "Howrah",
    "direction": "Bidirectional (Published Register)",
    "depot": "Unverified (not listed in WBTC intra-city register)",
    "operatingStatus": "published_in_register",
    "liveStatusVerified": false,
    "sourceUrl": "https://wbtconline.in/assets/pdf/INTRA_CITY_RTS_Latest-small.pdf",
    "verifiedDate": "2026-12-13",
    "fareInr": null,
    "occupancy": null,
    "occupancyPercent": null,
    "vehicleReg": null,
    "stopIds": [
      "garia",
      "baghajatin",
      "jadavpur",
      "golpark",
      "gariahat",
      "rashbehari",
      "hazra",
      "elgin",
      "park-street",
      "esplanade",
      "bbd-bag",
      "howrah-bridge-east",
      "howrah-station"
    ],
    "initialProgress": 0.2,
    "speedPerTick": 0.012,
    "baseEtaMinutes": 4,
    "nextHeadwayMinutes": 12,
    "secondarySourceUrl": "https://transport.wb.gov.in/order-002-126-wbtc-dated-26-05-2020-wbtc-city-route-buses-cstc-routes/",
    "verificationStatus": "verified_in_wbtc_register",
    "officialStopSequence": [
      "Raipur Club",
      "Baghajatin",
      "Jadavpur",
      "Golpark",
      "Gariahat",
      "R.B. Avenue",
      "Hazra",
      "Chakraberia",
      "Elgin",
      "Birla Taramondal",
      "Park Street",
      "Esplanade",
      "B.B.D. Bag",
      "Howrah Bridge"
    ],
    "routeDataNote": "Official stop sequence transcribed from WBTC register; map uses only coordinate-backed stops already present in the project."
  },
  {
    "id": "wbtc-ac-12",
    "busNumber": "AC-12",
    "name": "New Town (Sapoorji) — Howrah",
    "category": "AC",
    "operator": "West Bengal Transport Corporation (WBTC)",
    "originTerminal": "New Town (Sapoorji)",
    "destinationTerminal": "Howrah",
    "direction": "Bidirectional (Published Register)",
    "depot": "Unverified (not listed in WBTC intra-city register)",
    "operatingStatus": "published_in_register",
    "liveStatusVerified": false,
    "sourceUrl": "https://wbtconline.in/assets/pdf/INTRA_CITY_RTS_Latest-small.pdf",
    "verifiedDate": "2026-12-13",
    "fareInr": null,
    "occupancy": null,
    "occupancyPercent": null,
    "vehicleReg": null,
    "stopIds": [
      "newtown-sapoorji",
      "narkel-bagan",
      "newtown",
      "sdf",
      "chingrighata",
      "science-city",
      "topsia",
      "exide",
      "esplanade",
      "bbd-bag",
      "howrah-station"
    ],
    "initialProgress": 0.22,
    "speedPerTick": 0.013,
    "baseEtaMinutes": 4,
    "nextHeadwayMinutes": 12,
    "secondarySourceUrl": "https://transport.wb.gov.in/order-002-126-wbtc-dated-26-05-2020-wbtc-city-route-buses-cstc-routes/",
    "verificationStatus": "verified_in_wbtc_register",
    "officialStopSequence": [
      "Narkel Bagan",
      "New Town",
      "SDF",
      "Chingrighata",
      "Science City",
      "Topsia",
      "Exide",
      "Esplanade",
      "B.B.D. Bag"
    ],
    "routeDataNote": "Official stop sequence transcribed from WBTC register; map uses only coordinate-backed stops already present in the project."
  },
  {
    "id": "wbtc-ac-12d",
    "busNumber": "AC-12D",
    "name": "Joka — Howrah",
    "category": "AC",
    "operator": "West Bengal Transport Corporation (WBTC)",
    "originTerminal": "Joka",
    "destinationTerminal": "Howrah",
    "direction": "Bidirectional (Published Register)",
    "depot": "Unverified (not listed in WBTC intra-city register)",
    "operatingStatus": "published_in_register",
    "liveStatusVerified": false,
    "sourceUrl": "https://wbtconline.in/assets/pdf/INTRA_CITY_RTS_Latest-small.pdf",
    "verifiedDate": "2026-12-13",
    "fareInr": null,
    "occupancy": null,
    "occupancyPercent": null,
    "vehicleReg": null,
    "stopIds": [
      "joka",
      "thakurpukur",
      "behala",
      "mominpur",
      "alipore-zoo",
      "pts",
      "rabindra-sadan",
      "esplanade",
      "bbd-bag",
      "howrah-station"
    ],
    "initialProgress": 0.18,
    "speedPerTick": 0.013,
    "baseEtaMinutes": 6,
    "nextHeadwayMinutes": 15,
    "secondarySourceUrl": "https://transport.wb.gov.in/order-002-126-wbtc-dated-26-05-2020-wbtc-city-route-buses-cstc-routes/",
    "verificationStatus": "verified_in_wbtc_register",
    "officialStopSequence": [
      "Thakurpukur",
      "Behala",
      "Mominpur",
      "Zoo",
      "PTS",
      "Rabindra Sadan",
      "Esplanade",
      "Mission Row Xing",
      "B.B.D. Bag"
    ],
    "routeDataNote": "Official stop sequence transcribed from WBTC register; map uses only coordinate-backed stops already present in the project."
  },
  {
    "id": "wbtc-ac-39",
    "busNumber": "AC-39",
    "name": "Howrah — Airport",
    "category": "AC",
    "operator": "West Bengal Transport Corporation (WBTC)",
    "originTerminal": "Howrah",
    "destinationTerminal": "Airport",
    "direction": "Bidirectional (Published Register)",
    "depot": "Unverified (not listed in WBTC intra-city register)",
    "operatingStatus": "published_in_register",
    "liveStatusVerified": false,
    "sourceUrl": "https://wbtconline.in/assets/pdf/INTRA_CITY_RTS_Latest-small.pdf",
    "verifiedDate": "2026-12-13",
    "fareInr": null,
    "occupancy": null,
    "occupancyPercent": null,
    "vehicleReg": null,
    "stopIds": [
      "howrah-station",
      "howrah-bridge-east",
      "bbd-bag",
      "esplanade",
      "lalbazar",
      "mg-road",
      "girish-park",
      "manicktala",
      "kankurgachi",
      "ultadanga",
      "lake-town",
      "baguiati",
      "kaikhali",
      "airport-gate-1"
    ],
    "initialProgress": 0.16,
    "speedPerTick": 0.012,
    "baseEtaMinutes": 5,
    "nextHeadwayMinutes": 14,
    "secondarySourceUrl": "https://transport.wb.gov.in/order-002-126-wbtc-dated-26-05-2020-wbtc-city-route-buses-cstc-routes/",
    "verificationStatus": "verified_in_wbtc_register",
    "officialStopSequence": [
      "Howrah Bridge East",
      "B.B.D. Bag",
      "Esplanade East",
      "Lalbazar",
      "Colutala Xing",
      "M.G. Road",
      "Girish Park",
      "Manicktala",
      "Kankurgachi",
      "Ultadanga",
      "Lake Town",
      "Baguiati",
      "Kaikhali",
      "Airport Gate No. 1"
    ],
    "routeDataNote": "Official stop sequence transcribed from WBTC register; map uses only coordinate-backed stops already present in the project."
  },
  {
    "id": "wbtc-ac-40",
    "busNumber": "AC-40",
    "name": "Airport Gate No. 1 — Howrah Maidan",
    "category": "AC",
    "operator": "West Bengal Transport Corporation (WBTC)",
    "originTerminal": "Airport Gate No. 1",
    "destinationTerminal": "Howrah Maidan",
    "direction": "Bidirectional (Published Register)",
    "depot": "Unverified (not listed in WBTC intra-city register)",
    "operatingStatus": "published_in_register",
    "liveStatusVerified": false,
    "sourceUrl": "https://wbtconline.in/assets/pdf/INTRA_CITY_RTS_Latest-small.pdf",
    "verifiedDate": "2026-12-13",
    "fareInr": null,
    "occupancy": null,
    "occupancyPercent": null,
    "vehicleReg": null,
    "stopIds": [
      "airport-gate-1",
      "nager-bazar",
      "lake-town",
      "shyambazar",
      "girish-park",
      "mg-road",
      "barabazar",
      "howrah-station",
      "howrah-maidan"
    ],
    "initialProgress": 0.2,
    "speedPerTick": 0.014,
    "baseEtaMinutes": 5,
    "nextHeadwayMinutes": 15,
    "secondarySourceUrl": "https://transport.wb.gov.in/order-002-126-wbtc-dated-26-05-2020-wbtc-city-route-buses-cstc-routes/",
    "verificationStatus": "verified_in_wbtc_register",
    "officialStopSequence": [
      "Nager Bazar",
      "Jessore Road",
      "Lake Town Xing",
      "Patipukur",
      "Shyambazar",
      "Girish Park",
      "M.G. Road",
      "Burrabazar",
      "Howrah Station"
    ],
    "routeDataNote": "Official stop sequence transcribed from WBTC register; map uses only coordinate-backed stops already present in the project."
  },
  {
    "id": "wbtc-e-1",
    "busNumber": "E-1",
    "name": "Jadavpore — Howrah",
    "category": "Express / Special (E-Series)",
    "operator": "West Bengal Transport Corporation (WBTC)",
    "originTerminal": "Jadavpore",
    "destinationTerminal": "Howrah",
    "direction": "Bidirectional (Published Register)",
    "depot": "Unverified (not listed in WBTC intra-city register)",
    "operatingStatus": "published_in_register",
    "liveStatusVerified": false,
    "sourceUrl": "https://wbtconline.in/assets/pdf/INTRA_CITY_RTS_Latest-small.pdf",
    "verifiedDate": "2026-12-13",
    "fareInr": null,
    "occupancy": null,
    "occupancyPercent": null,
    "vehicleReg": null,
    "stopIds": [
      "jadavpur",
      "dhakuria",
      "golpark",
      "rashbehari",
      "hazra",
      "elgin",
      "rabindra-sadan",
      "park-street",
      "esplanade",
      "bbd-bag",
      "howrah-station"
    ],
    "initialProgress": 0.25,
    "speedPerTick": 0.014,
    "baseEtaMinutes": 4,
    "nextHeadwayMinutes": 10,
    "secondarySourceUrl": "https://transport.wb.gov.in/order-002-126-wbtc-dated-26-05-2020-wbtc-city-route-buses-cstc-routes/",
    "verificationStatus": "verified_in_wbtc_register",
    "officialStopSequence": [
      "Jadavpur",
      "Dhakuria",
      "Golpark",
      "Lake Kali Bari",
      "R.B. Avenue",
      "Hazra",
      "Elgin",
      "Rabindra Sadan",
      "Park Street",
      "Esplanade",
      "B.B.D. Bag",
      "Howrah"
    ],
    "routeDataNote": "Official stop sequence transcribed from WBTC register; map uses only coordinate-backed stops already present in the project."
  },
  {
    "id": "wbtc-e-4",
    "busNumber": "E-4",
    "name": "Parnasree — Howrah",
    "category": "Express / Special (E-Series)",
    "operator": "West Bengal Transport Corporation (WBTC)",
    "originTerminal": "Parnasree",
    "destinationTerminal": "Howrah",
    "direction": "Bidirectional (Published Register)",
    "depot": "Unverified (not listed in WBTC intra-city register)",
    "operatingStatus": "published_in_register",
    "liveStatusVerified": false,
    "sourceUrl": "https://wbtconline.in/assets/pdf/INTRA_CITY_RTS_Latest-small.pdf",
    "verifiedDate": "2026-12-13",
    "fareInr": null,
    "occupancy": null,
    "occupancyPercent": null,
    "vehicleReg": null,
    "stopIds": [
      "parnasree",
      "taratala",
      "mominpur",
      "khidirpur",
      "esplanade",
      "bbd-bag",
      "howrah-bridge-east",
      "howrah-station"
    ],
    "initialProgress": 0.2,
    "speedPerTick": 0.015,
    "baseEtaMinutes": 5,
    "nextHeadwayMinutes": 12,
    "secondarySourceUrl": "https://transport.wb.gov.in/order-002-126-wbtc-dated-26-05-2020-wbtc-city-route-buses-cstc-routes/",
    "verificationStatus": "verified_in_wbtc_register",
    "officialStopSequence": [
      "Taratala Xing",
      "Mominpur",
      "Khiderpur",
      "Casurina Avenue",
      "Esplanade",
      "B.B.D. Bag",
      "Howrah Bridge East",
      "Howrah Station"
    ],
    "routeDataNote": "Official stop sequence transcribed from WBTC register; map uses only coordinate-backed stops already present in the project."
  },
  {
    "id": "wbtc-s-2",
    "busNumber": "S-2",
    "name": "Kundghat — Howrah",
    "category": "Special (S-Series)",
    "operator": "West Bengal Transport Corporation (WBTC)",
    "originTerminal": "Kundghat",
    "destinationTerminal": "Howrah",
    "direction": "Bidirectional (Published Register)",
    "depot": "Unverified (not listed in WBTC intra-city register)",
    "operatingStatus": "published_in_register",
    "liveStatusVerified": false,
    "sourceUrl": "https://wbtconline.in/assets/pdf/INTRA_CITY_RTS_Latest-small.pdf",
    "verifiedDate": "2026-12-13",
    "fareInr": null,
    "occupancy": null,
    "occupancyPercent": null,
    "vehicleReg": null,
    "stopIds": [
      "kudghat",
      "tollygunge-tram-depot",
      "tollygunge-phari",
      "rashbehari",
      "hazra",
      "elgin",
      "esplanade",
      "bbd-bag",
      "howrah-bridge-east",
      "howrah-station"
    ],
    "initialProgress": 0.22,
    "speedPerTick": 0.014,
    "baseEtaMinutes": 5,
    "nextHeadwayMinutes": 12,
    "secondarySourceUrl": "https://transport.wb.gov.in/order-002-126-wbtc-dated-26-05-2020-wbtc-city-route-buses-cstc-routes/",
    "verificationStatus": "verified_in_wbtc_register",
    "officialStopSequence": [
      "Chandi Ghosh Road",
      "Tollygunge Tram Depot",
      "Tollygunge Phari",
      "Rashbehari Avenue",
      "Hazra",
      "Elgin",
      "Esplanade",
      "B.B.D. Bag",
      "Howrah Bridge East",
      "Howrah Bridge"
    ],
    "routeDataNote": "Official stop sequence transcribed from WBTC register; map uses only coordinate-backed stops already present in the project."
  },
  {
    "id": "wbtc-ac-30",
    "busNumber": "AC-30",
    "name": "Lake Town (Jaya Cinema) — Howrah Station",
    "category": "AC",
    "operator": "West Bengal Transport Corporation (WBTC)",
    "originTerminal": "Lake Town (Jaya Cinema)",
    "destinationTerminal": "Howrah Station",
    "direction": "Bidirectional (Published Register)",
    "depot": "Unverified (not listed in WBTC intra-city register)",
    "operatingStatus": "published_in_register",
    "liveStatusVerified": false,
    "sourceUrl": "https://wbtconline.in/assets/pdf/INTRA_CITY_RTS_Latest-small.pdf",
    "secondarySourceUrl": "https://transport.wb.gov.in/order-002-126-wbtc-dated-26-05-2020-wbtc-city-route-buses-cstc-routes/",
    "verificationStatus": "verified_in_wbtc_register",
    "verifiedDate": "2026-12-13",
    "fareInr": null,
    "occupancy": null,
    "occupancyPercent": null,
    "vehicleReg": null,
    "stopIds": [
      "lake-town",
      "ultadanga",
      "kankurgachi",
      "manicktala",
      "girish-park",
      "mg-road",
      "barabazar",
      "howrah-station"
    ],
    "initialProgress": 0.2,
    "speedPerTick": 0.014,
    "baseEtaMinutes": 5,
    "nextHeadwayMinutes": 15,
    "officialStopSequence": [
      "HUDCO / Ultadanga",
      "Kankurgachi",
      "Manicktala",
      "Girish Park / C.R. Avenue Xing",
      "M.G. Road Xing",
      "Burrabazar"
    ],
    "routeDataNote": "Official stop sequence transcribed from WBTC register; map uses only coordinate-backed stops already present in the project."
  }
];

export function interpolateRoutePosition(
  stopIds: string[],
  progress: number
): {
  coords: [number, number];
  floatIndex: number;
  currentStop: BusStop;
  previousStop: BusStop | null;
  nextStop: BusStop;
} {
  const clamped = Math.max(0, Math.min(1, progress));
  const maxIdx = stopIds.length - 1;
  const floatIndex = clamped * maxIdx;
  const idxA = Math.min(maxIdx, Math.floor(floatIndex));
  const idxB = Math.min(maxIdx, idxA + 1);
  const t = floatIndex - idxA;

  const stopA = STOP_BY_ID[stopIds[idxA]];
  const stopB = STOP_BY_ID[stopIds[idxB]];

  const lat = stopA.coords[0] + (stopB.coords[0] - stopA.coords[0]) * t;
  const lng = stopA.coords[1] + (stopB.coords[1] - stopA.coords[1]) * t;

  return {
    coords: [lat, lng],
    floatIndex,
    currentStop: stopA,
    previousStop: idxA > 0 ? STOP_BY_ID[stopIds[idxA - 1]] : null,
    nextStop: stopB,
  };
}

export function findBusesForJourney(
  sourceId: string,
  destinationId: string,
  tickOffset: number
): MatchedBus[] {
  if (!sourceId || !destinationId || sourceId === destinationId) {
    return [];
  }

  const directMatches: MatchedBus[] = [];

  for (const route of KOLKATA_ROUTES) {
    const srcIdx = route.stopIds.indexOf(sourceId);
    const dstIdx = route.stopIds.indexOf(destinationId);

    if (srcIdx !== -1 && dstIdx !== -1) {
      const orderedStopIds =
        srcIdx < dstIdx ? route.stopIds : [...route.stopIds].reverse();

      const orderedSrcIdx = orderedStopIds.indexOf(sourceId);
      const orderedDstIdx = orderedStopIds.indexOf(destinationId);
      const precedingStopIndex = orderedDstIdx - 1;
      const precedingStop =
        precedingStopIndex >= 0
          ? STOP_BY_ID[orderedStopIds[precedingStopIndex]]
          : null;

      const stopsBetween = orderedStopIds
        .slice(orderedSrcIdx, orderedDstIdx + 1)
        .map((id) => STOP_BY_ID[id]);

      const startProgress = Math.max(
        0,
        orderedSrcIdx / Math.max(1, orderedStopIds.length - 1) - 0.06
      );
      const simulatedProgress = Math.min(
        1,
        startProgress + tickOffset * (route.speedPerTick * 2.2)
      );

      const pos = interpolateRoutePosition(orderedStopIds, simulatedProgress);

      const stopDiff = Math.max(1, orderedDstIdx - orderedSrcIdx);
      const journeySpan = Math.max(0.001, orderedDstIdx - orderedSrcIdx);
      const journeyProgressPercent = Math.round(
        Math.max(
          0,
          Math.min(100, ((pos.floatIndex - orderedSrcIdx) / journeySpan) * 100)
        )
      );

      const hasDepartedPrecedingStop =
        precedingStopIndex >= 0 &&
        pos.floatIndex > precedingStopIndex + 0.05 &&
        pos.floatIndex < orderedDstIdx;

      const hasReachedDestination = pos.floatIndex >= orderedDstIdx - 0.02;

      const etaToSource = Math.max(
        0,
        Math.round(
          route.baseEtaMinutes +
            Math.max(0, orderedSrcIdx - pos.floatIndex) * 2.5
        )
      );
      const tripDuration = stopDiff * 6 + 4;

      directMatches.push({
        ...route,
        stopIds: orderedStopIds,
        sourceStop: STOP_BY_ID[sourceId],
        destinationStop: STOP_BY_ID[destinationId],
        precedingStop,
        precedingStopIndex,
        destinationIndex: orderedDstIdx,
        stopsBetween,
        etaToSourceMinutes: etaToSource,
        tripDurationMinutes: tripDuration,
        isDirect: true,
        currentStopFloatIndex: pos.floatIndex,
        currentStop: pos.currentStop,
        previousStop: pos.previousStop,
        currentCoords: pos.coords,
        nextStop: pos.nextStop,
        journeyProgressPercent,
        hasDepartedPrecedingStop,
        hasReachedDestination,
        gpsMode: 'simulated',
      });
    }
  }

  return directMatches.sort(
    (a, b) => a.etaToSourceMinutes - b.etaToSourceMinutes
  );
}
