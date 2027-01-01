"use strict";
// Adapted names and WGS84 coordinates from Honest Hawaiʻi, honesthawaii.com,
// checked 2026-12-09 (200 records). CC BY 4.0:
// https://creativecommons.org/licenses/by/4.0/
// https://github.com/rprovine/honest-hawaii-data/blob/main/places.json
// Only names, island, lat/lng extracted; names adapted to match existing app albums.
// Coordinates are approximate stops or parking points, not verified boundaries.
const HAWAII_PHOTO_COORDINATES=[
  [
    "Diamond Head",
    "Oahu",
    21.2614,
    -157.8059
  ],
  [
    "Iolani Palace",
    "Oahu",
    21.3067,
    -157.8587
  ],
  [
    "Bishop Museum",
    "Oahu",
    21.3331,
    -157.8707
  ],
  [
    "Kakaako",
    "Oahu",
    21.296,
    -157.859
  ],
  [
    "Manoa Falls",
    "Oahu",
    21.3326,
    -157.8008
  ],
  [
    "Lyon Arboretum",
    "Oahu",
    21.3334,
    -157.8034
  ],
  [
    "Waikiki Beach",
    "Oahu",
    21.2766,
    -157.827
  ],
  [
    "Waikiki Aquarium",
    "Oahu",
    21.2657,
    -157.8217
  ],
  [
    "KCC Farmers Market",
    "Oahu",
    21.2687,
    -157.8017
  ],
  [
    "Ala Moana Beach Park",
    "Oahu",
    21.288,
    -157.847
  ],
  [
    "Foster Botanical Garden",
    "Oahu",
    21.3164,
    -157.8578
  ],
  [
    "Chinatown Honolulu",
    "Oahu",
    21.3129,
    -157.8628
  ],
  [
    "National Memorial Cemetery of the Pacific (Punchbowl)",
    "Oahu",
    21.3125,
    -157.8461
  ],
  [
    "Pearl Harbor National Memorial",
    "Oahu",
    21.3649,
    -157.939
  ],
  [
    "Keaīwa Heiau & ʻAiea Loop Trail",
    "Oahu",
    21.399,
    -157.905
  ],
  [
    "Hanauma Bay Nature Preserve",
    "Oahu",
    21.269,
    -157.6938
  ],
  [
    "Koko Crater Trail",
    "Oahu",
    21.2843,
    -157.6905
  ],
  [
    "Halona Blowhole",
    "Oahu",
    21.2823,
    -157.6768
  ],
  [
    "Sandy Beach",
    "Oahu",
    21.2864,
    -157.6734
  ],
  [
    "Makapuʻu Lighthouse Trail",
    "Oahu",
    21.3035,
    -157.6497
  ],
  [
    "Waimanalo Beach",
    "Oahu",
    21.3311,
    -157.6946
  ],
  [
    "Kailua Beach Park",
    "Oahu",
    21.3966,
    -157.7259
  ],
  [
    "Lanikai Pillbox Trail (Kaiwa Ridge)",
    "Oahu",
    21.3896,
    -157.718
  ],
  [
    "Nuuanu Pali Lookout",
    "Oahu",
    21.3667,
    -157.7933
  ],
  [
    "Ulupo Heiau",
    "Oahu",
    21.3856,
    -157.7531
  ],
  [
    "Hoomaluhia Botanical Garden",
    "Oahu",
    21.3883,
    -157.807
  ],
  [
    "Byodo-In Temple",
    "Oahu",
    21.4316,
    -157.8322
  ],
  [
    "Heeia State Park",
    "Oahu",
    21.4395,
    -157.809
  ],
  [
    "Kualoa Regional Park",
    "Oahu",
    21.5153,
    -157.8371
  ],
  [
    "Kahana Bay",
    "Oahu",
    21.5555,
    -157.8725
  ],
  [
    "Laie Point State Wayside",
    "Oahu",
    21.6483,
    -157.9137
  ],
  [
    "Malaekahana Beach",
    "Oahu",
    21.662,
    -157.931
  ],
  [
    "Kahuku shrimp trucks",
    "Oahu",
    21.681,
    -157.952
  ],
  [
    "Sunset Beach",
    "Oahu",
    21.678,
    -158.0397
  ],
  [
    "Ehukai Beach (Banzai Pipeline)",
    "Oahu",
    21.6648,
    -158.0509
  ],
  [
    "Shark's Cove",
    "Oahu",
    21.6513,
    -158.0624
  ],
  [
    "Puu O Mahuka Heiau",
    "Oahu",
    21.6415,
    -158.0592
  ],
  [
    "Waimea Bay",
    "Oahu",
    21.64,
    -158.0651
  ],
  [
    "Waimea Valley",
    "Oahu",
    21.6364,
    -158.0548
  ],
  [
    "Laniakea Beach (Turtle Beach)",
    "Oahu",
    21.619,
    -158.085
  ],
  [
    "Haleiwa",
    "Oahu",
    21.5928,
    -158.1034
  ],
  [
    "Kūkaniloko Birthstones",
    "Oahu",
    21.5047,
    -158.0363
  ],
  [
    "Dole Plantation",
    "Oahu",
    21.5254,
    -158.0378
  ],
  [
    "Ko Olina Lagoons",
    "Oahu",
    21.3365,
    -158.1243
  ],
  [
    "Pokai Bay",
    "Oahu",
    21.4425,
    -158.1895
  ],
  [
    "Mākaha Beach",
    "Oahu",
    21.4764,
    -158.2196
  ],
  [
    "Kaena Point",
    "Oahu",
    21.556,
    -158.249
  ],
  [
    "Keawaula Beach (Yokohama Bay)",
    "Oahu",
    21.5545,
    -158.2495
  ],
  [
    "Haleakala Summit",
    "Maui",
    20.7097,
    -156.2533
  ],
  [
    "Haleakala Summit",
    "Maui",
    20.7151,
    -156.2498
  ],
  [
    "Sliding Sands Trail (Keoneheehee)",
    "Maui",
    20.7142,
    -156.251
  ],
  [
    "Hosmer Grove",
    "Maui",
    20.7678,
    -156.2365
  ],
  [
    "Kula farms & lavender",
    "Maui",
    20.74,
    -156.33
  ],
  [
    "Upcountry Farmers Market (Saturdays)",
    "Maui",
    20.821,
    -156.3296
  ],
  [
    "Makawao",
    "Maui",
    20.8565,
    -156.313
  ],
  [
    "Paia",
    "Maui",
    20.9147,
    -156.382
  ],
  [
    "Baldwin Beach Park",
    "Maui",
    20.9133,
    -156.3924
  ],
  [
    "Ho'okipa Beach Park",
    "Maui",
    20.9348,
    -156.357
  ],
  [
    "Twin Falls",
    "Maui",
    20.9133,
    -156.243
  ],
  [
    "Kaumahina State Wayside",
    "Maui",
    20.8714,
    -156.1693
  ],
  [
    "Iao Valley State Monument",
    "Maui",
    20.881,
    -156.546
  ],
  [
    "Kepaniwai Park & Heritage Gardens",
    "Maui",
    20.8831,
    -156.5353
  ],
  [
    "Wailuku",
    "Maui",
    20.889,
    -156.5035
  ],
  [
    "Halekiʻi-Pihana Heiau",
    "Maui",
    20.9049,
    -156.4916
  ],
  [
    "Kanahā Pond Wildlife Sanctuary",
    "Maui",
    20.8915,
    -156.4571
  ],
  [
    "Kanahā Beach",
    "Maui",
    20.9005,
    -156.4388
  ],
  [
    "Maui Swap Meet (Saturdays)",
    "Maui",
    20.8888,
    -156.4775
  ],
  [
    "Waihee Ridge Trail",
    "Maui",
    20.9528,
    -156.5324
  ],
  [
    "Maui Ocean Center",
    "Maui",
    20.792,
    -156.511
  ],
  [
    "Keālia Coastal Boardwalk",
    "Maui",
    20.796,
    -156.4865
  ],
  [
    "Papawai Point Lookout",
    "Maui",
    20.7755,
    -156.5365
  ],
  [
    "Kamaʻole Beach Parks I, II & III",
    "Maui",
    20.7213,
    -156.4474
  ],
  [
    "Keawakapu Beach",
    "Maui",
    20.705,
    -156.446
  ],
  [
    "Wailea Beach Path",
    "Maui",
    20.689,
    -156.442
  ],
  [
    "Ulua & Mōkapu beaches",
    "Maui",
    20.6905,
    -156.4437
  ],
  [
    "Maluaka Beach (Mākena)",
    "Maui",
    20.6468,
    -156.4427
  ],
  [
    "Mākena (Big Beach)",
    "Maui",
    20.631,
    -156.446
  ],
  [
    "ʻĀhihi-Kīnaʻu Natural Area Reserve",
    "Maui",
    20.6235,
    -156.4455
  ],
  [
    "La Pérouse Bay & Hoapili Trail",
    "Maui",
    20.599,
    -156.421
  ],
  [
    "Puʻu Kekaʻa (Black Rock)",
    "Maui",
    20.927,
    -156.695
  ],
  [
    "Napili Bay",
    "Maui",
    20.9963,
    -156.6684
  ],
  [
    "Kapalua Bay",
    "Maui",
    21.0007,
    -156.667
  ],
  [
    "Kapalua Coastal Trail",
    "Maui",
    21.0013,
    -156.6663
  ],
  [
    "Honolua Bay",
    "Maui",
    21.0147,
    -156.6395
  ],
  [
    "Nakalele Blowhole",
    "Maui",
    21.028,
    -156.589
  ],
  [
    "Ohai Trail",
    "Maui",
    21.0153,
    -156.5704
  ],
  [
    "Keʻanae Peninsula",
    "Maui",
    20.8655,
    -156.1461
  ],
  [
    "Waiʻānapanapa black-sand beach",
    "Maui",
    20.7883,
    -156.0019
  ],
  [
    "Hāna town",
    "Maui",
    20.7575,
    -155.9884
  ],
  [
    "Kahanu Garden & Piʻilanihale Heiau",
    "Maui",
    20.805,
    -156.0386
  ],
  [
    "Hamoa Beach",
    "Maui",
    20.7191,
    -155.9878
  ],
  [
    "Wailua Falls (Maui)",
    "Maui",
    20.6836,
    -156.0306
  ],
  [
    "Pīpīwai Trail (Kīpahulu)",
    "Maui",
    20.662,
    -156.045
  ],
  [
    "Aliʻi Drive & Huliheʻe Palace",
    "Big Island (Hawaii)",
    19.639,
    -155.996
  ],
  [
    "Kahaluʻu Beach Park",
    "Big Island (Hawaii)",
    19.579,
    -155.967
  ],
  [
    "Lāʻaloa (Magic Sands) Beach",
    "Big Island (Hawaii)",
    19.5943,
    -155.9719
  ],
  [
    "Kaloko-Honokohau National Historical Park",
    "Big Island (Hawaii)",
    19.678,
    -156.02
  ],
  [
    "Kua Bay (Maniniʻōwali)",
    "Big Island (Hawaii)",
    19.8114,
    -156.008
  ],
  [
    "Kona coffee farms",
    "Big Island (Hawaii)",
    19.52,
    -155.92
  ],
  [
    "Kona Coffee Living History Farm",
    "Big Island (Hawaii)",
    19.4907,
    -155.9139
  ],
  [
    "Kealakekua Bay & Hikiau Heiau",
    "Big Island (Hawaii)",
    19.4756,
    -155.9194
  ],
  [
    "Puʻuhonua o Hōnaunau",
    "Big Island (Hawaii)",
    19.42,
    -155.91
  ],
  [
    "Two Step (Hōnaunau Bay)",
    "Big Island (Hawaii)",
    19.4231,
    -155.914
  ],
  [
    "St. Benedict's Painted Church",
    "Big Island (Hawaii)",
    19.4351,
    -155.8883
  ],
  [
    "Hookena Beach Park",
    "Big Island (Hawaii)",
    19.3797,
    -155.8979
  ],
  [
    "Kiholo Bay",
    "Big Island (Hawaii)",
    19.86,
    -155.929
  ],
  [
    "Anaehoomalu Bay (A-Bay)",
    "Big Island (Hawaii)",
    19.9155,
    -155.8898
  ],
  [
    "Puakō Petroglyph Preserve",
    "Big Island (Hawaii)",
    19.9546,
    -155.8556
  ],
  [
    "Hapuna Beach",
    "Big Island (Hawaii)",
    19.993,
    -155.825
  ],
  [
    "Puʻukoholā Heiau",
    "Big Island (Hawaii)",
    20.028,
    -155.8211
  ],
  [
    "Lapakahi State Historical Park",
    "Big Island (Hawaii)",
    20.1693,
    -155.8976
  ],
  [
    "Hāwī & Kapaʻau",
    "Big Island (Hawaii)",
    20.239,
    -155.8315
  ],
  [
    "Pololu Valley Lookout",
    "Big Island (Hawaii)",
    20.204,
    -155.733
  ],
  [
    "Waimea (Kamuela) town",
    "Big Island (Hawaii)",
    20.0217,
    -155.6686
  ],
  [
    "Waipio Valley Lookout",
    "Big Island (Hawaii)",
    20.118,
    -155.584
  ],
  [
    "Honokaʻa town",
    "Big Island (Hawaii)",
    20.0756,
    -155.4639
  ],
  [
    "Laupāhoehoe Point",
    "Big Island (Hawaii)",
    19.9933,
    -155.2404
  ],
  [
    "Akaka Falls",
    "Big Island (Hawaii)",
    19.8538,
    -155.1522
  ],
  [
    "Hawaiʻi Tropical Bioreserve & Garden (Onomea)",
    "Big Island (Hawaii)",
    19.8084,
    -155.0937
  ],
  [
    "Waiānuenue (Rainbow Falls)",
    "Big Island (Hawaii)",
    19.7193,
    -155.1083
  ],
  [
    "Peʻepeʻe Falls & Boiling Pots",
    "Big Island (Hawaii)",
    19.7154,
    -155.1306
  ],
  [
    "Hilo Farmers Market",
    "Big Island (Hawaii)",
    19.724,
    -155.087
  ],
  [
    "Pacific Tsunami Museum",
    "Big Island (Hawaii)",
    19.7259,
    -155.0867
  ],
  [
    "Liliʻuokalani Gardens & Moku Ola",
    "Big Island (Hawaii)",
    19.7264,
    -155.0684
  ],
  [
    "Imiloa Astronomy Center",
    "Big Island (Hawaii)",
    19.7008,
    -155.089
  ],
  [
    "Richardson Ocean Park",
    "Big Island (Hawaii)",
    19.7356,
    -155.0134
  ],
  [
    "Panaʻewa Rainforest Zoo",
    "Big Island (Hawaii)",
    19.6545,
    -155.0742
  ],
  [
    "Kīlauea summit overlooks",
    "Big Island (Hawaii)",
    19.4296,
    -155.2571
  ],
  [
    "Kilauea Iki Trail",
    "Big Island (Hawaii)",
    19.4166,
    -155.2429
  ],
  [
    "Nahuku (Thurston Lava Tube)",
    "Big Island (Hawaii)",
    19.4137,
    -155.2386
  ],
  [
    "Chain of Craters Road",
    "Big Island (Hawaii)",
    19.2945,
    -155.0979
  ],
  [
    "Puu Loa Petroglyphs",
    "Big Island (Hawaii)",
    19.2889,
    -155.1298
  ],
  [
    "Punaluʻu black-sand beach",
    "Big Island (Hawaii)",
    19.136,
    -155.505
  ],
  [
    "Ka Lae (South Point)",
    "Big Island (Hawaii)",
    18.9115,
    -155.6812
  ],
  [
    "Papakolea Green Sand Beach",
    "Big Island (Hawaii)",
    18.9358,
    -155.6467
  ],
  [
    "Maunakea stargazing",
    "Big Island (Hawaii)",
    19.761,
    -155.456
  ],
  [
    "Kauai Museum",
    "Kauai",
    21.975,
    -159.3683
  ],
  [
    "Kalapaki Beach",
    "Kauai",
    21.9602,
    -159.3517
  ],
  [
    "Alekoko (Menehune) Fishpond Overlook",
    "Kauai",
    21.9487,
    -159.3722
  ],
  [
    "Kauaʻi Community Market (Saturdays)",
    "Kauai",
    21.9694,
    -159.396
  ],
  [
    "Wailua Falls",
    "Kauai",
    22.0383,
    -159.379
  ],
  [
    "Lydgate Beach Park",
    "Kauai",
    22.0368,
    -159.3373
  ],
  [
    "ʻŌpaekaʻa Falls & Wailua River",
    "Kauai",
    22.045,
    -159.357
  ],
  [
    "Poliʻahu Heiau",
    "Kauai",
    22.0465,
    -159.354
  ],
  [
    "Nounou (Sleeping Giant) East Trail",
    "Kauai",
    22.06,
    -159.345
  ],
  [
    "Kapaʻa town",
    "Kauai",
    22.0747,
    -159.3192
  ],
  [
    "Ke Ala Hele Makalae coastal path",
    "Kauai",
    22.09,
    -159.31
  ],
  [
    "Kīlauea Point Lighthouse",
    "Kauai",
    22.231,
    -159.402
  ],
  [
    "Anini Beach",
    "Kauai",
    22.2244,
    -159.4499
  ],
  [
    "Hanalei Valley Lookout",
    "Kauai",
    22.2123,
    -159.483
  ],
  [
    "ʻOkolehao Trail",
    "Kauai",
    22.2065,
    -159.4785
  ],
  [
    "Hanalei town",
    "Kauai",
    22.203,
    -159.4957
  ],
  [
    "Hanalei Bay",
    "Kauai",
    22.212,
    -159.498
  ],
  [
    "Limahuli Garden & Preserve",
    "Kauai",
    22.2183,
    -159.5765
  ],
  [
    "Mākua (Tunnels) Beach",
    "Kauai",
    22.2238,
    -159.5609
  ],
  [
    "Hāʻena Beach Park & Maniniholo Dry Cave",
    "Kauai",
    22.2198,
    -159.5661
  ],
  [
    "Keʻe Beach & Hāʻena State Park",
    "Kauai",
    22.221,
    -159.583
  ],
  [
    "Hanakāpīʻai Falls (Kalalau Trail)",
    "Kauai",
    22.186,
    -159.592
  ],
  [
    "Poipu Beach Park",
    "Kauai",
    21.874,
    -159.454
  ],
  [
    "Maha'ulepu Heritage Trail",
    "Kauai",
    21.8743,
    -159.439
  ],
  [
    "Old Koloa Town",
    "Kauai",
    21.9043,
    -159.4657
  ],
  [
    "Prince Kūhiō Park",
    "Kauai",
    21.882,
    -159.472
  ],
  [
    "Lawai Beach",
    "Kauai",
    21.8816,
    -159.476
  ],
  [
    "Allerton & McBryde Gardens",
    "Kauai",
    21.8864,
    -159.4928
  ],
  [
    "Spouting Horn",
    "Kauai",
    21.885,
    -159.493
  ],
  [
    "Hanapēpē Valley Lookout",
    "Kauai",
    21.92,
    -159.5629
  ],
  [
    "Hanapēpē town",
    "Kauai",
    21.912,
    -159.589
  ],
  [
    "Salt Pond Beach Park",
    "Kauai",
    21.9003,
    -159.6073
  ],
  [
    "Pāʻulaʻula (Russian Fort Elizabeth)",
    "Kauai",
    21.9507,
    -159.6648
  ],
  [
    "Waimea town (Kauaʻi)",
    "Kauai",
    21.9586,
    -159.6708
  ],
  [
    "Kekaha Beach",
    "Kauai",
    21.9724,
    -159.7316
  ],
  [
    "Waimea Canyon Lookout",
    "Kauai",
    22.0718,
    -159.6612
  ],
  [
    "Puʻu Hinahina Lookout",
    "Kauai",
    22.1089,
    -159.6694
  ],
  [
    "Kōkeʻe Museum",
    "Kauai",
    22.1304,
    -159.6576
  ],
  [
    "Awaawapuhi Trail",
    "Kauai",
    22.1414,
    -159.6487
  ],
  [
    "Kalalau & Puʻu o Kila Lookouts",
    "Kauai",
    22.152,
    -159.646
  ],
  [
    "Pihea Trail & Alakaʻi Swamp",
    "Kauai",
    22.1478,
    -159.6309
  ],
  [
    "Kaunakakai town & hot bread",
    "Molokai",
    21.0903,
    -157.0226
  ],
  [
    "Kaunakakai Saturday market",
    "Molokai",
    21.0903,
    -157.0226
  ],
  [
    "Kaunakakai Wharf",
    "Molokai",
    21.083,
    -157.027
  ],
  [
    "Kapuaiwa Coconut Grove",
    "Molokai",
    21.087,
    -157.039
  ],
  [
    "Pāpōhaku Beach",
    "Molokai",
    21.189,
    -157.247
  ],
  [
    "Kepuhi Beach",
    "Molokai",
    21.1854,
    -157.2487
  ],
  [
    "Kapukahehu (Dixie Maru) Beach",
    "Molokai",
    21.1412,
    -157.2889
  ],
  [
    "Kalaupapa Overlook",
    "Molokai",
    21.176,
    -157.0072
  ],
  [
    "Kauleonānāhoa (Phallic Rock)",
    "Molokai",
    21.1754,
    -157.0078
  ],
  [
    "St. Joseph Church (Kamalō)",
    "Molokai",
    21.049,
    -156.8765
  ],
  [
    "East End drive & fishponds",
    "Molokai",
    21.065,
    -156.87
  ],
  [
    "Twenty Mile Beach (Kumimi)",
    "Molokai",
    21.1062,
    -156.746
  ],
  [
    "Hālawa Valley & beach",
    "Molokai",
    21.16,
    -156.736
  ],
  [
    "Lānaʻi City & Dole Park",
    "Lanai",
    20.8277,
    -156.9198
  ],
  [
    "Lanai Culture & Heritage Center",
    "Lanai",
    20.8261,
    -156.918
  ],
  [
    "Munro Trail",
    "Lanai",
    20.7803,
    -156.8784
  ],
  [
    "Hulopoe Bay",
    "Lanai",
    20.74,
    -156.887
  ],
  [
    "Puu Pehe (Sweetheart Rock)",
    "Lanai",
    20.734,
    -156.89
  ],
  [
    "Kaunolū Village Site",
    "Lanai",
    20.7343,
    -156.9641
  ],
  [
    "Shipwreck Beach",
    "Lanai",
    20.905,
    -156.873
  ],
  [
    "Keōmuku Village & Ka Lanakila Church",
    "Lanai",
    20.8495,
    -156.8267
  ],
  [
    "Keahiakawelo (Garden of the Gods)",
    "Lanai",
    20.878,
    -157
  ],
  [
    "Polihua Beach",
    "Lanai",
    20.9208,
    -157.0375
  ]
];
