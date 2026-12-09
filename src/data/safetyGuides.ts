export type DisasterId =
  | 'flood'
  | 'earthquake'
  | 'cyclone'
  | 'landslide'
  | 'wildfire'
  | 'heatwave'
  | 'outage';

export interface SafetyGuide {
  id: DisasterId;
  name: string;
  shortLabel: string;
  summary: string;
  doNow: string[];
  doNotDo: string[];
  suppliesNeeded: string[];
}

export const SAFETY_GUIDES: SafetyGuide[] = [
  {
    id: 'flood',
    name: 'Flood & Heavy Rain',
    shortLabel: 'Flood',
    summary:
      'Move away from rising water quickly and keep drinking water safe until floodwaters go down.',
    doNow: [
      'Move to higher ground or an upper floor right away if water is rising.',
      'Turn off your main electricity switch and gas valve if water starts entering your home.',
      'Drink only bottled, boiled, or purified water — tap water may be unsafe.',
      'Check your Offline Map to find higher roads and nearby shelters before leaving.',
      'Keep important documents, phone, power bank, and medicines in a waterproof bag.',
    ],
    doNotDo: [
      'Never walk, swim, or drive through moving floodwater (even shallow water can sweep away a car).',
      'Do not touch electrical wires, outlets, or wet appliances while standing in water.',
      'Do not let children play in floodwater — it can carry sharp debris and germs.',
    ],
    suppliesNeeded: [
      'Clean drinking water (3 days supply)',
      'Ready-to-eat food and baby supplies',
      'Flashlight, extra batteries, and phone power bank',
      'First-aid kit and daily medicines',
    ],
  },
  {
    id: 'earthquake',
    name: 'Earthquake',
    shortLabel: 'Earthquake',
    summary:
      'Protect your head and neck during shaking, and watch out for falling objects and aftershocks.',
    doNow: [
      'DROP onto your hands and knees so you do not get knocked down.',
      'COVER your head and neck under a sturdy table or desk, away from glass and heavy shelves.',
      'HOLD ON until the shaking completely stops.',
      'Once shaking stops, go outside carefully to an open area away from buildings and power lines.',
      'Be ready for smaller aftershocks that can follow minutes or hours later.',
    ],
    doNotDo: [
      'Do not use elevators right after an earthquake — use the stairs.',
      'Do not light matches, candles, or stoves if you smell gas or suspect a leak.',
      'Do not stand in doorways or near brick walls, windows, or tall furniture.',
    ],
    suppliesNeeded: [
      'Sturdy shoes (to protect feet from broken glass)',
      'Whistle (to call for help if trapped)',
      'First-aid kit, drinking water, and dust masks',
      'Flashlight and portable radio',
    ],
  },
  {
    id: 'cyclone',
    name: 'Cyclone / Hurricane / High Winds',
    shortLabel: 'Cyclone / Storm',
    summary:
      'Stay inside a strong room away from windows until officials announce the storm has fully passed.',
    doNow: [
      'Stay indoors in a small interior room, hallway, or bathroom away from windows.',
      'Fill clean bottles and containers with drinking water before power or pipes fail.',
      'Charge phones and power banks completely ahead of the storm.',
      'Follow local evacuation orders immediately if you live near the coast or in a weak roof home.',
      'Wait for official all-clear updates before going outside.',
    ],
    doNotDo: [
      'Do not go outside during the calm "eye" of the storm — strong winds can restart suddenly from the other direction.',
      'Do not go near fallen power lines, flooded streets, or broken trees after the storm.',
      'Never run a fuel generator indoors or in a closed garage.',
    ],
    suppliesNeeded: [
      'Stored drinking water and dry food',
      'Flashlights, batteries, and spare phone charger',
      'Rain gear, blankets, and hygiene kits',
      'Emergency whistle and medical pack',
    ],
  },
  {
    id: 'landslide',
    name: 'Landslide / Mudslide',
    shortLabel: 'Landslide',
    summary:
      'Leave steep slopes and valley paths immediately if you hear rumbling or see cracking ground.',
    doNow: [
      'Move away from the path of mud or falling rocks as fast as possible — move sideways or to higher solid ground.',
      'Watch for warning signs: tilting trees, widening cracks in roads/walls, or sudden muddy water in streams.',
      'Warn neighbors nearby, especially elderly people who may need help moving quickly.',
      'Wait for local authorities to inspect slopes before returning home.',
    ],
    doNotDo: [
      'Do not stay near steep hillsides, riverbanks, or narrow mountain valleys during heavy rain.',
      'Do not cross a road covered in mud or rocks — another slide can happen without warning.',
    ],
    suppliesNeeded: [
      'Grab-and-go bag with water, snacks, and medicines',
      'Flashlight and warm blanket',
      'Offline city map for safe detour routes',
    ],
  },
  {
    id: 'wildfire',
    name: 'Wildfire & Heavy Smoke',
    shortLabel: 'Wildfire',
    summary:
      'Leave early when told to evacuate, and protect your lungs from thick smoke.',
    doNow: [
      'Evacuate immediately when local officials issue an evacuation order — do not wait until roads are blocked.',
      'Close all windows, doors, and air vents if sheltering briefly indoors to keep smoke out.',
      'Wear a well-fitting N95 mask (or damp cloth in an emergency) if smoke is thick.',
      'Keep car windows closed and set car air conditioning to recirculate indoor air.',
    ],
    doNotDo: [
      'Do not drive into heavy smoke where you cannot see the road ahead.',
      'Do not return to your home until officials confirm the fire is out and roads are safe.',
    ],
    suppliesNeeded: [
      'N95 or dust masks',
      'Drinking water and eye drops',
      'Long-sleeve cotton clothing and sturdy shoes',
      'Copies of IDs and prescription medicines',
    ],
  },
  {
    id: 'heatwave',
    name: 'Extreme Heat / Heatwave',
    shortLabel: 'Heatwave',
    summary:
      'Stay cool, drink water often, and check on children, older adults, and outdoor workers.',
    doNow: [
      'Drink clean water regularly throughout the day, even before you feel thirsty.',
      'Stay in shaded or cool indoor places during the hottest afternoon hours (11 AM – 4 PM).',
      'Cool down with damp cloths on the neck and wrists or a cool shower.',
      'Call or visit elderly family members and neighbors to make sure they are safe and hydrated.',
      'Get medical help immediately if someone has dizziness, confusion, hot dry skin, or stops sweating.',
    ],
    doNotDo: [
      'Never leave children, older adults, or pets inside a parked car, even for a few minutes.',
      'Avoid heavy outdoor physical work during peak midday heat.',
    ],
    suppliesNeeded: [
      'Extra drinking water and oral rehydration packets (ORS)',
      'Light, loose-fitting cotton clothes and sun hat',
      'Battery fan or cooling towels',
    ],
  },
  {
    id: 'outage',
    name: 'Power Outage & Water Cutoff',
    shortLabel: 'Power / Water Out',
    summary:
      'Keep food safe, prevent carbon monoxide poisoning, and purify drinking water if needed.',
    doNow: [
      'Use battery flashlights or phone lights instead of open flames.',
      'Keep refrigerator and freezer doors closed as much as possible to keep food cold.',
      'Unplug sensitive electronics so sudden power surges do not damage them when power returns.',
      'Boil tap water for at least 1 minute (or use water purification tablets) if a boil-water notice is active.',
    ],
    doNotDo: [
      'NEVER run a gas generator, charcoal grill, or camp stove inside your home, basement, or garage — fumes are deadly.',
      'Do not use candles near curtains, beds, or paper.',
    ],
    suppliesNeeded: [
      'Flashlights, spare batteries, and charged power banks',
      'Bottled water or water purification tablets',
      'Shelf-stable food that does not need cooking',
    ],
  },
];
