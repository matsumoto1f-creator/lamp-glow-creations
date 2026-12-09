// Smart leads: a cheat sheet for every engine lead, so a rep walks into the call already talking
// the owner's language. Who this kind of business is, how its money moves, what is going on in its
// world this time of year, how it would use working capital right now, the words it uses, what it
// will push back with, and an opener built from all of that plus the lead's own records.
//
// Written playbooks, not a model: the same lead always gets the same sheet, nothing is made up
// about the business, and it costs nothing to show. No imports, so the Deno tests load it as is.
//
// Rep-facing copy. Never the word "loan": an MCA is a purchase of future receivables. Never promise
// approval, amounts or rates.

export type Season = "winter" | "spring" | "summer" | "fall";
export type SeasonNote = {
  /** for the rep to read: what is going on in their world */
  now: string;
  /** for the rep to read: what the money would be for */
  use: string;
  /**
   * Said out loud, after "We help ... find working capital": one plain sentence about their season.
   * It has to be true on every day of the season, and in warm states too: only winter has a warm
   * version, so spring, summer and fall lines are heard in Florida as well.
   */
  say: string;
  /** said out loud last: one question about their business, answered in a sentence, no pitch in it */
  ask: string;
};
export type Pushback = { they: string; you: string };

export type Playbook = {
  key: string;
  /** "a home improvement contractor": reads in a sentence */
  label: string;
  /** "contractors": for the opener */
  plural: string;
  /** who they are and how money moves through the business */
  who: string;
  /** what working capital does for them, any time of year */
  uses: string[];
  /** words and ideas that make the rep sound like they know the trade */
  language: string[];
  pushback: Pushback[];
  seasons: Record<Season, SeasonNote>;
  /** winter where it barely snows (the South and West): replaces seasons.winter there */
  warmWinter?: SeasonNote;
};

const CONTRACTOR: Playbook = {
  key: "contractor",
  label: "a contractor",
  plural: "contractors",
  who: "An owner-operator or small crew doing renovations, repairs or new work. They buy materials and pay crews before the customer pays, often in stages (deposit, progress payments, final), so cash is always tied up in jobs that aren't finished.",
  uses: [
    "Materials for the next job before the deposit clears",
    "Making payroll for the crew while waiting on a progress payment",
    "Taking on a bigger job they'd otherwise have to turn down",
    "Equipment or a second truck so two jobs can run at once",
  ],
  language: [
    "draws and progress payments",
    "retainage (the part held back until the job is signed off)",
    "carrying the job",
    "materials up front",
    "the backlog: jobs signed but not started",
  ],
  pushback: [
    {
      they: "I get paid when the job's done, I'm fine.",
      you: "Makes sense. What happens when two jobs need materials the same week? That gap is what this covers, and it's paid back out of the deposits coming in.",
    },
    {
      they: "I don't want to owe anybody.",
      you: "It's an advance against money your customers already owe you, paid back as those payments come in, not a fixed bill every month.",
    },
  ],
  seasons: {
    winter: {
      now: "Outdoor work slows hard in the cold months and many crews sit idle until March, while bills and payroll for the people they want to keep don't stop.",
      use: "Carry the crew through the slow months, or buy materials now at off-season prices for the spring backlog.",
      say: "Winter's slow for a lot of crews, and it's hard to keep good people on the payroll until spring.",
      ask: "How's work looking for your crew this winter?",
    },
    spring: {
      now: "The busy season is starting: homeowners sign the projects they planned all winter, and everyone needs materials and crews at once.",
      use: "Front-load materials and hire for the spring rush so they can say yes to every signed job.",
      say: "Spring's when the jobs people planned all winter get signed, and everyone needs crews and materials at once.",
      ask: "How full is your schedule for the spring?",
    },
    summer: {
      now: "Peak season. Crews are stretched across several jobs and progress payments lag behind the work.",
      use: "Cover the gap between the work done and the draws coming in, so they can keep taking jobs.",
      say: "Summer's the busy stretch for a lot of crews, with several jobs going and progress payments coming in behind the work.",
      ask: "How many jobs is your crew running right now?",
    },
    fall: {
      now: "The race to close out exterior jobs before the cold, and to get paid before the holidays slow everything down.",
      use: "Finish this season's jobs strong and carry the crew into a slow winter.",
      say: "For a lot of crews, fall's the push to finish outdoor jobs before winter and get paid before the holidays.",
      ask: "How's the crew doing on wrapping up this season's jobs?",
    },
  },
  warmWinter: {
    now: "Winter is a working season where it doesn't freeze, and snowbird and holiday-break projects keep the schedule full.",
    use: "Materials and payroll for the winter jobs while customers pay on completion.",
    say: "Winter's usually a busy season where you are, and a lot of customers don't pay until the job's done.",
    ask: "How's your schedule looking for the next couple of months?",
  },
};

const TRUCKING: Playbook = {
  key: "trucking",
  label: "a trucking company",
  plural: "trucking companies",
  who: "A carrier with its own trucks hauling for brokers and shippers. Fuel, insurance, repairs and weekly driver pay go out every week, while brokers and shippers usually pay in 30 to 60 days.",
  uses: [
    "Fuel and driver pay while invoices sit unpaid for 30 to 60 days",
    "A repair or new tires that would otherwise park a truck",
    "Insurance down payments and renewals",
    "A deposit on another truck to take more loads",
  ],
  language: [
    "loads and lanes",
    "broker pay terms (net 30, net 45)",
    "factoring (selling invoices to get paid sooner)",
    "deadhead miles (driving empty)",
    "a truck down = no revenue",
  ],
  pushback: [
    {
      they: "I already factor my invoices.",
      you: "Lots of carriers do. Factoring covers the invoices; this covers everything else, like a repair or an insurance payment, without touching your factoring.",
    },
    {
      they: "Rates are bad right now, I can't take on more.",
      you: "That's exactly when one breakdown hurts most. Having cash for repairs keeps every truck earning.",
    },
  ],
  seasons: {
    winter: {
      now: "After the holiday rush, freight slows in January and February, and winter is hard on equipment: tires, batteries, breakdowns.",
      use: "Keep the trucks running and the drivers paid through the slow freight months.",
      say: "Freight usually slows down in January and February, and winter's hard on the trucks.",
      ask: "How are loads looking for you this winter?",
    },
    spring: {
      now: "Freight picks up with produce season and construction materials, and spring is when many carriers renew insurance and plates.",
      use: "Insurance and registration costs, and catching up on maintenance put off over winter.",
      say: "Freight picks up in the spring with produce and construction loads, and a lot of carriers renew insurance and plates.",
      ask: "How are loads looking for you this spring?",
    },
    summer: {
      now: "Produce and construction freight keep lanes busy, and the heat is hard on tires and cooling systems.",
      use: "Repairs and fuel while carrying more loads on 30 to 60 day pay.",
      say: "Summer keeps the lanes busy with produce and construction freight, and the heat is hard on tires.",
      ask: "How are the trucks holding up this summer?",
    },
    fall: {
      now: "Peak season: retail restocking for the holidays and harvest freight. Lots of loads, but the more they haul, the more cash sits in unpaid invoices.",
      use: "Fuel and driver pay so they can take every peak-season load, plus winter prep for the trucks.",
      say: "Fall's peak season for freight, and the more loads you haul, the more invoices you're waiting on.",
      ask: "How are loads looking for you this fall?",
    },
  },
};

const AUTO_REPAIR: Playbook = {
  key: "auto_repair",
  label: "an auto repair shop",
  plural: "auto shops",
  who: "A licensed repair or inspection shop with bays, lifts and techs to keep busy. Parts are bought up front, insurance and fleet customers can pay slowly, and one equipment purchase can eat a month's cash.",
  uses: [
    "New equipment: a lift, an alignment rack, diagnostic tools for newer cars",
    "Parts inventory so cars don't sit waiting on orders",
    "Covering payroll while insurance jobs are paid",
    "Hiring another tech to open an empty bay",
  ],
  language: [
    "bays and car count",
    "parts on hand vs. special order",
    "insurance work and waiting on adjusters",
    "diagnostic equipment for newer vehicles",
    "techs are hard to find",
  ],
  pushback: [
    {
      they: "Business is steady, I don't need anything.",
      you: "Good to hear. If you could add one thing that brings in more cars, a lift or a tech, what would it be?",
    },
    {
      they: "I'll just put it on a credit card.",
      you: "A card works for small things. For a lift or a hire, this is paid back from the jobs it brings in, not on a fixed monthly bill.",
    },
  ],
  seasons: {
    winter: {
      now: "Cold weather brings batteries, tires, heaters and pothole damage, but holiday spending can leave customers slow to approve big repairs.",
      use: "Stock winter parts and keep techs paid while customers put off bigger jobs.",
      say: "Winter brings in battery and tire work, but many customers hold off on big repairs until their tax refund comes in.",
      ask: "How busy are your bays this winter?",
    },
    spring: {
      now: "Tax refund season: customers finally approve the repairs they put off all winter, and inspections and tire changeovers pick up.",
      use: "Parts and a tech to handle the spring rush of approved repairs.",
      say: "Spring's when a lot of customers finally say yes to the repairs they put off all winter.",
      ask: "How's your car count looking this spring?",
    },
    summer: {
      now: "Road trip season: AC, cooling systems, tires and brakes before travel.",
      use: "Inventory and equipment for the busy summer car count.",
      say: "Summer's road trip season, so it's AC, cooling systems, tires and brakes before people head out.",
      ask: "How full are your bays this summer?",
    },
    fall: {
      now: "Winter prep: tires, batteries and heating checks, and a good time to add equipment before the cold-weather rush.",
      use: "Winter parts inventory and equipment upgrades before the busy months.",
      say: "Fall's when a lot of drivers get their cars ready for winter, with tires, batteries and heating checks.",
      ask: "How's business looking heading into winter?",
    },
  },
  warmWinter: {
    now: "Mild winters keep cars on the road, and snowbirds and holiday travel bring in extra work.",
    use: "Parts and techs to keep up with steady winter work.",
    say: "Winters are mild where you are, so cars stay on the road, and snowbirds bring in extra work.",
    ask: "How busy are your bays this winter?",
  },
};

const USED_CARS: Playbook = {
  key: "used_cars",
  label: "a used car dealer",
  plural: "used car dealers",
  who: "A dealer buying cars at auction or on trade, reconditioning them and selling off the lot. Every car on the lot is cash sitting still until it sells.",
  uses: [
    "Buying more inventory at auction while prices are right",
    "Reconditioning: getting cars front-line ready faster",
    "Covering floor plan payments when sales slow",
  ],
  language: [
    "inventory turn: how fast cars sell",
    "auction buys",
    "recon (getting a car ready to sell)",
    "floor plan",
    "front-line ready",
  ],
  pushback: [
    {
      they: "I already have a floor plan.",
      you: "This doesn't replace it. It covers what the floor plan won't: recon, a good auction buy, or a slow month.",
    },
  ],
  seasons: {
    winter: {
      now: "December and January are slow on the lot, then tax refund season in February brings buyers back in force.",
      use: "Stock up before tax season so the lot is full when refund buyers show up.",
      say: "Used car lots are usually slow around the holidays, until tax refunds bring buyers back in February.",
      ask: "How's the lot looking for you this winter?",
    },
    spring: {
      now: "Tax refund season is the busiest stretch of the year for used cars.",
      use: "Keep inventory turning: buy more at auction as cars sell.",
      say: "Spring's usually one of the busiest stretches of the year for used cars.",
      ask: "How fast are cars selling for you this spring?",
    },
    summer: {
      now: "Steady sales and family car buying before school starts.",
      use: "Inventory and recon to keep the lot full.",
      say: "Summer's steady for used cars, with a lot of families buying before school starts.",
      ask: "How's your inventory looking this summer?",
    },
    fall: {
      now: "Sales slow into the holidays, so it's a chance to buy inventory at auction while others hold back.",
      use: "Buy well now for the tax season rush in February.",
      say: "Sales usually slow down heading into the holidays, and a lot of dealers hold back at auction.",
      ask: "How's the lot looking heading into the holidays?",
    },
  },
};

const TOWING: Playbook = {
  key: "towing",
  label: "a towing company",
  plural: "towing companies",
  who: "Operators with tow trucks and flatbeds running police rotation, motor club and private calls. Trucks are expensive, motor clubs and insurers pay on their own schedule, and a truck down means calls go to a competitor.",
  uses: [
    "Repairs or a new truck so no calls are missed",
    "Fuel and driver pay while motor club and insurance payments come in",
    "Storage yard costs",
  ],
  language: [
    "rotation lists",
    "motor club calls",
    "flatbeds and wreckers",
    "impound and storage fees",
    "response time",
  ],
  pushback: [
    {
      they: "It's feast or famine, I can't commit to payments.",
      you: "That's why this is paid back as a share of what comes in. Busy weeks pay more, slow weeks less.",
    },
  ],
  seasons: {
    winter: {
      now: "Storms and ice mean the busiest calls of the year, and the hardest weather on the trucks.",
      use: "Keep every truck on the road and drivers paid through storm season.",
      say: "Storms and ice make winter the busiest time for towing, and it's the hardest on the trucks.",
      ask: "How are the trucks holding up this winter?",
    },
    spring: {
      now: "Calls ease off after winter, which is the time to fix what winter broke.",
      use: "Repairs and maintenance after a hard winter.",
      say: "For a lot of towing companies, calls ease off in the spring, and it's time to fix what winter broke.",
      ask: "How did the trucks come through the winter?",
    },
    summer: {
      now: "Heat breakdowns and road trip traffic keep calls steady.",
      use: "Fuel, repairs and maybe another truck for the summer volume.",
      say: "Summer keeps calls steady, with heat breakdowns and road trip traffic.",
      ask: "How are calls looking for you this summer?",
    },
    fall: {
      now: "Getting the fleet ready before the winter storm season.",
      use: "Repairs, tires and maybe another truck before the storms hit.",
      say: "Fall's when a lot of towing companies get their trucks ready for winter.",
      ask: "How are the trucks looking going into winter?",
    },
  },
  warmWinter: {
    now: "Holiday and snowbird traffic keeps winter calls steady where there's no ice.",
    use: "Fuel and repairs to keep up with winter traffic.",
    say: "Winters are mild where you are, and snowbird traffic keeps the calls steady.",
    ask: "How are calls looking for you this winter?",
  },
};

const RESTAURANT: Playbook = {
  key: "restaurant",
  label: "a restaurant",
  plural: "restaurants",
  who: "An owner-run restaurant living on card sales every day. Food, payroll and rent go out every week, margins are thin, and one broken cooler or a slow month can wipe out the cushion.",
  uses: [
    "Kitchen equipment repair or replacement",
    "Stocking up for a busy season or an event",
    "Payroll through a slow month",
    "A refresh: patio, signage, a new menu",
  ],
  language: [
    "covers (guests served)",
    "food cost and labor cost",
    "catering and private events",
    "slow nights and the weekend rush",
    "card sales every day",
  ],
  pushback: [
    {
      they: "Margins are too thin for this.",
      you: "That's exactly why payments come out as a small share of daily card sales: a slow day takes less, a busy day more.",
    },
    {
      they: "I had a bad experience with one of these.",
      you: "I hear that a lot. What went wrong last time? I'll show you the numbers in dollars up front so there are no surprises.",
    },
  ],
  seasons: {
    winter: {
      now: "After the holiday parties, January and February are the slowest months for most restaurants.",
      use: "Cover payroll and rent through the post-holiday slowdown, or fix equipment while it's quiet.",
      say: "After the holiday parties, January and February are slow for a lot of restaurants.",
      ask: "How's business looking for you this winter?",
    },
    spring: {
      now: "Business picks back up: patios open, graduations, Mother's Day.",
      use: "Get ready for the season: patio, staff, inventory.",
      say: "Spring's when business picks back up for a lot of restaurants, with graduations and Mother's Day.",
      ask: "How's business picking up for you this spring?",
    },
    summer: {
      now: "Patio and tourist season in many places, while others slow down when regulars go on vacation.",
      use: "Staff and stock for the summer, or bridge a slow stretch.",
      say: "Summer's busy with patios and tourists in a lot of places, and slower where regulars go on vacation.",
      ask: "Is summer busier or slower for you?",
    },
    fall: {
      now: "The holidays are coming: office parties, catering and gift cards. It's the most profitable stretch for many restaurants, if they're staffed and stocked for it.",
      use: "Stock up and staff up for holiday parties and catering, and build a cushion before the January slowdown.",
      say: "The holidays bring office parties, catering and gift cards, and that's a big stretch for a lot of restaurants.",
      ask: "How are you getting ready for the holidays?",
    },
  },
};

const HOTEL: Playbook = {
  key: "hotel",
  label: "a hotel",
  plural: "hotels",
  who: "An independent or franchised property with rooms to fill, staff to pay and upkeep that never stops. Revenue swings with the season, and online travel agencies pay on their own schedule.",
  uses: [
    "Room renovations and repairs that keep reviews up",
    "Payroll and supplies through the off-season",
    "Franchise-required upgrades (PIPs)",
  ],
  language: [
    "occupancy and ADR (average daily rate)",
    "OTAs (Expedia, Booking.com)",
    "PIP (franchise property improvement plan)",
    "shoulder season",
    "reviews and rankings",
  ],
  pushback: [
    {
      they: "We're waiting until the busy season.",
      you: "The rooms you fix now are the ones that book at a better rate when it's busy. This is paid back from that revenue.",
    },
  ],
  seasons: {
    winter: {
      now: "Off-season for many properties outside ski and warm destinations: a window for renovations before spring.",
      use: "Fix up rooms while occupancy is low, so they're ready for the busy season.",
      say: "Winter's the off-season for a lot of hotels, which is when many do their renovations.",
      ask: "How's occupancy looking for you this winter?",
    },
    spring: {
      now: "Bookings build toward the summer and event season.",
      use: "Finish upgrades and staff up before the summer rush.",
      say: "Spring's when bookings start building toward summer and event season.",
      ask: "How are bookings looking for the summer?",
    },
    summer: {
      now: "Peak season for most leisure travel.",
      use: "Supplies and staff to run full, and repairs that can't wait.",
      say: "Summer's peak season for a lot of hotels, with leisure travel at its busiest.",
      ask: "How full are you running this summer?",
    },
    fall: {
      now: "The shoulder season between summer travel and holiday travel, when rooms are harder to fill.",
      use: "Holiday-ready upgrades and a cushion for the winter dip.",
      say: "Fall's the in-between stretch for a lot of hotels, after summer travel and before the holidays.",
      ask: "How are bookings looking for the next couple of months?",
    },
  },
};

const RETAIL: Playbook = {
  key: "retail",
  label: "a retail store",
  plural: "retailers",
  who: "A store that buys inventory weeks or months before it sells. The money is on the shelves, and a lot of the year's profit depends on being stocked for the right season.",
  uses: [
    "Holiday or seasonal inventory before the rush",
    "A bulk buy at a supplier discount",
    "Marketing to bring in traffic",
    "Store upgrades: displays, signage, a point-of-sale system",
  ],
  language: [
    "inventory turns",
    "open-to-buy (budget for new stock)",
    "the holiday season",
    "supplier terms and bulk discounts",
    "foot traffic",
  ],
  pushback: [
    {
      they: "I'll wait and see how the season goes.",
      you: "The stores that do best in a season are the ones that bought for it early. Shelves that are empty in December don't sell.",
    },
  ],
  seasons: {
    winter: {
      now: "After the holiday peak comes the January slowdown, returns and clearance.",
      use: "Bridge the slow months, and buy spring stock at good prices.",
      say: "January and February are slow for a lot of stores, with returns and clearance sales after the holidays.",
      ask: "How's foot traffic looking this winter?",
    },
    spring: {
      now: "New season stock, tax refund spending, Easter and Mother's Day.",
      use: "Spring inventory and marketing.",
      say: "Spring brings new season stock, Easter and Mother's Day.",
      ask: "How's your stock looking for the spring?",
    },
    summer: {
      now: "Back-to-school buying starts in July.",
      use: "Inventory for back-to-school and an early start on holiday orders.",
      say: "Summer means back-to-school shopping, and holiday orders aren't far behind.",
      ask: "How are you set for back-to-school?",
    },
    fall: {
      now: "Holiday season is about to hit. Black Friday through December is the biggest stretch of the year for most stores, and the inventory has to be on the shelves before it starts.",
      use: "Stock up for the holidays so the shelves are full for the rush.",
      say: "The holidays are the biggest stretch of the year for a lot of stores, from Black Friday through December.",
      ask: "How are you set for the holidays?",
    },
  },
};

const JEWELRY: Playbook = {
  key: "jewelry",
  label: "a jewelry store",
  plural: "jewelers",
  who: "A jeweler with expensive inventory in the case, custom work and repairs. A handful of seasons make the year: the holidays, Valentine's Day, engagement and wedding season.",
  uses: [
    "Holiday inventory before December",
    "Buying gold or stones when the price is right",
    "Custom orders that need materials before the customer pays in full",
  ],
  language: [
    "engagement season (December to Valentine's Day)",
    "the case and the memo (consignment) goods",
    "custom and bridal",
    "gold price",
    "repairs and walk-ins",
  ],
  pushback: [
    {
      they: "I don't want to overbuy.",
      you: "Fair. What sold out on you last holiday season? Stocking just those is what this is for.",
    },
  ],
  seasons: {
    winter: {
      now: "December is the biggest month of the year, right into engagement season and Valentine's Day.",
      use: "Keep the case full from the holidays through Valentine's Day.",
      say: "December's the biggest month of the year for jewelers, and engagement season runs right through Valentine's Day.",
      ask: "How's the case looking this winter?",
    },
    spring: {
      now: "Wedding season is coming, plus Mother's Day and graduations.",
      use: "Bridal and gift inventory for the spring and summer.",
      say: "Spring brings wedding season, Mother's Day and graduations.",
      ask: "How's bridal looking for you this year?",
    },
    summer: {
      now: "Wedding season, and a slower stretch for walk-in gift buying.",
      use: "Bridal inventory, and planning holiday buys early.",
      say: "Summer's wedding season, though walk-in gift buying is slower.",
      ask: "How's the bridal side doing this summer?",
    },
    fall: {
      now: "The holidays are about to hit. People are buying gifts, and jewelers have to stock the case before December. Engagement season starts right after.",
      use: "Holiday inventory in the case before December.",
      say: "The holidays are the biggest stretch for jewelers, and the case has to be stocked before December.",
      ask: "How's the case looking for the holidays?",
    },
  },
};

const CAR_WASH: Playbook = {
  key: "car_wash",
  label: "a car wash",
  plural: "car washes",
  who: "A car wash with costly equipment, water, chemicals and staff. Volume depends on the weather, and more and more washes run monthly memberships.",
  uses: [
    "Equipment repair or upgrades",
    "Payroll through slow weeks",
    "Marketing a membership program",
  ],
  language: [
    "car count",
    "memberships (unlimited plans)",
    "tunnel and equipment",
    "chemicals and water",
  ],
  pushback: [
    {
      they: "The weather decides my month, not me.",
      you: "That's why payments follow your sales: rainy weeks pay less, sunny weeks more.",
    },
  ],
  seasons: {
    winter: {
      now: "Salt and snow mean big days after every storm, and the cold is hard on equipment.",
      use: "Keep the equipment running for the post-storm rushes.",
      say: "Salt and snow mean big days after every storm, and the cold is hard on the equipment.",
      ask: "How busy does it get after a storm?",
    },
    spring: {
      now: "Pollen and the spring clean-up keep the line busy.",
      use: "Upgrades and memberships to lock in the busy season.",
      say: "Pollen and the spring clean-up keep the line busy at a lot of washes.",
      ask: "How's the line looking this spring?",
    },
    summer: {
      now: "Steady volume, and a good time to push memberships.",
      use: "Marketing and equipment.",
      say: "Summer's steady for a lot of washes, and a good time to sign people up for memberships.",
      ask: "How's the summer looking for your wash?",
    },
    fall: {
      now: "Getting the equipment ready before the winter salt season.",
      use: "Repairs and upgrades before winter.",
      say: "Fall's when a lot of washes get their equipment ready for winter.",
      ask: "How's the equipment holding up?",
    },
  },
  warmWinter: {
    now: "Mild weather keeps winter volume steady.",
    use: "Upgrades and memberships.",
    say: "Winters are mild where you are, so the volume stays pretty steady.",
    ask: "How's volume been this winter?",
  },
};

const LANDSCAPING: Playbook = {
  key: "landscaping",
  label: "a landscaping company",
  plural: "landscapers",
  who: "Crews, trucks and mowers on a seasonal schedule. In cold places many switch to snow removal in winter, which means plows, salt and a second set of equipment.",
  uses: [
    "Equipment: mowers, trucks, a plow",
    "Payroll for crews at the start of the season",
    "Salt and snow gear before the first storm",
  ],
  language: [
    "maintenance contracts",
    "crews and routes",
    "snow removal",
    "salt",
    "the spring rush",
  ],
  pushback: [
    {
      they: "I make my money in the season, I'm fine.",
      you: "And the season starts before the money does. This carries you from the first payroll to the first payments.",
    },
  ],
  seasons: {
    winter: {
      now: "In cold places it's plowing and salting season: equipment and salt costs up front, paid when the property owners pay.",
      use: "Salt, plows and fuel for the storm season.",
      say: "For a lot of landscapers, winter's plowing and salting season, and the salt and equipment get paid for up front.",
      ask: "How's winter looking for your crews?",
    },
    spring: {
      now: "The busiest start of the year: clean-ups, new contracts, every crew back at work at once.",
      use: "Payroll and equipment for the spring rush before the first contracts pay.",
      say: "For a lot of landscapers, spring's the busiest start of the year, with clean-ups and new contracts.",
      ask: "How's the spring rush shaping up?",
    },
    summer: {
      now: "Mowing routes and installs run full.",
      use: "Another crew or truck to add routes.",
      say: "Summer's when mowing routes and installs run full.",
      ask: "How full are your routes right now?",
    },
    fall: {
      now: "Leaf clean-ups, then getting plows and salt ready before the first storm.",
      use: "Snow equipment and salt before winter.",
      say: "For a lot of landscapers, fall means leaf clean-ups and getting set up for the winter.",
      ask: "How's the season wrapping up for you?",
    },
  },
  warmWinter: {
    now: "Year-round work where it doesn't freeze, with winter planting and maintenance.",
    use: "Equipment and crews.",
    say: "Winters are mild where you are, so the work keeps going, with planting and maintenance.",
    ask: "How's winter work looking for your crews?",
  },
};

const SCRAP: Playbook = {
  key: "scrap",
  label: "a scrap metal yard",
  plural: "scrap yards",
  who: "A yard buying metal for cash and selling it in bulk to processors and mills. They have to pay sellers on the spot, and their own buyers pay on terms, while metal prices move.",
  uses: [
    "Cash to buy more metal when prices are good",
    "Equipment: a baler, a shear, trucks, containers",
  ],
  language: ["ferrous and non-ferrous", "the spread", "tonnage", "mill prices"],
  pushback: [
    {
      they: "Metal prices are all over the place.",
      you: "Which is why having cash on hand when prices are good matters. This gives you buying power on your schedule.",
    },
  ],
  seasons: {
    winter: {
      now: "Less metal comes in during the cold months.",
      use: "Equipment and repairs while it's slower.",
      say: "Winter's a slower stretch for a lot of yards, with less metal coming in.",
      ask: "How's volume been coming in this winter?",
    },
    spring: {
      now: "Clean-out and construction season brings more metal in.",
      use: "Cash to buy the extra volume.",
      say: "Spring clean-outs and construction bring more metal into the yard.",
      ask: "How's the volume coming in this spring?",
    },
    summer: {
      now: "Steady volume from construction and demolition.",
      use: "Buying power and equipment.",
      say: "Summer's steady, with construction and demolition keeping metal coming in.",
      ask: "How's the volume holding up this summer?",
    },
    fall: {
      now: "A last push before winter slows the yard.",
      use: "Buy volume now, and equipment for the winter.",
      say: "Fall's the last push for a lot of yards before winter slows things down.",
      ask: "How's the yard looking going into winter?",
    },
  },
};

const SERVICE: Playbook = {
  key: "service",
  label: "a service business",
  plural: "service businesses",
  who: "A business that sells its time and skill: labor, parts and travel go out before the customer pays.",
  uses: [
    "Payroll while invoices are paid",
    "Tools, vans and equipment",
    "Marketing to fill the schedule",
  ],
  language: ["the schedule", "service calls", "parts and labor", "repeat customers"],
  pushback: [
    {
      they: "We're doing fine.",
      you: "Good. If you had extra cash this month, where would it make you more money?",
    },
  ],
  seasons: {
    winter: {
      now: "Work slows down in January and February for a lot of service businesses, but payroll and the other bills keep coming.",
      use: "Carry payroll through the slow weeks.",
      say: "January and February are slower for a lot of service businesses, but the bills keep coming.",
      ask: "How's your schedule looking this winter?",
    },
    spring: {
      now: "Customers are spending again after the winter.",
      use: "Tools and staff for the busier months.",
      say: "Customers start spending again in the spring, and the calls pick back up.",
      ask: "How's your schedule filling up this spring?",
    },
    summer: {
      now: "A steady season for most service work.",
      use: "Grow: another van, another tech.",
      say: "Summer's a steady season for most service work.",
      ask: "How's the schedule looking this summer?",
    },
    fall: {
      now: "Year-end is coming, and it's the time to set up for next year.",
      use: "Equipment and a cushion for the winter.",
      say: "Year-end is coming, and a lot of service businesses use the fall to set up for next year.",
      ask: "How are you getting set up for next year?",
    },
  },
};

const STORAGE: Playbook = {
  key: "storage",
  label: "a storage business",
  plural: "storage operators",
  who: "A self-storage or warehouse operator with steady monthly rent coming in, and building costs, upkeep and expansion going out.",
  uses: [
    "Repairs and upgrades: gates, cameras, units",
    "Expansion: more units or space",
    "Marketing to fill empty units",
  ],
  language: ["occupancy", "units and square feet", "move-ins and move-outs", "rent roll"],
  pushback: [
    {
      they: "Our income is steady.",
      you: "That steady income is what makes this easy to qualify for. What would you add if cash wasn't the hold-up?",
    },
  ],
  seasons: {
    winter: {
      now: "The slowest time for move-ins.",
      use: "Upgrades and marketing before the spring moving season.",
      say: "Winter's the slowest time of year for move-ins.",
      ask: "How's occupancy holding up this winter?",
    },
    spring: {
      now: "Moving season is starting.",
      use: "Get units ready and marketed.",
      say: "Spring is when moving season starts and move-ins pick up.",
      ask: "How are move-ins looking this spring?",
    },
    summer: {
      now: "Peak moving season, and students.",
      use: "Capacity for the busy months.",
      say: "Summer's peak moving season, with students needing space too.",
      ask: "How full are your units this summer?",
    },
    fall: {
      now: "Move-ins slow after summer.",
      use: "Improvements while it's quieter.",
      say: "Move-ins slow down after the summer rush.",
      ask: "How's occupancy looking this fall?",
    },
  },
};

const GENERAL: Playbook = {
  key: "general",
  label: "a local business",
  plural: "business owners",
  who: "An established local business. Money comes in from customers and goes out to staff, suppliers and rent, rarely on the same days.",
  uses: [
    "Inventory or supplies ahead of a busy stretch",
    "Equipment that pays for itself",
    "Payroll through a slow month",
    "Marketing to bring in more customers",
  ],
  language: ["cash flow", "the busy season", "suppliers", "growth"],
  pushback: [
    {
      they: "I'm not interested.",
      you: "No problem. Just so I know for later: is there a time of year when cash gets tight for you?",
    },
  ],
  seasons: {
    winter: {
      now: "Sales slow down in January and February for a lot of businesses, but rent, payroll and suppliers still have to be paid.",
      use: "A cushion through the slow months.",
      say: "January and February are slow for a lot of businesses, but the bills keep coming.",
      ask: "How's cash flow looking for you over the next couple of months?",
    },
    spring: {
      now: "Business picks back up after the winter.",
      use: "Get ready for the busy months.",
      say: "Business picks back up after the winter for a lot of owners.",
      ask: "How's business picking up for you this spring?",
    },
    summer: {
      now: "Busy for some, slow vacation months for others.",
      use: "Stock for the season, or bridge the slow weeks.",
      say: "Summer's busy for some businesses, and slow for others when people go on vacation.",
      ask: "Is summer busier or slower for you?",
    },
    fall: {
      now: "The holidays and year-end are coming.",
      use: "Prepare for the year-end rush and a slower January.",
      say: "The holidays and year-end are coming, and a lot of owners are getting ready for them.",
      ask: "How are you getting ready for the end of the year?",
    },
  },
};

export const PLAYBOOKS: Playbook[] = [
  CONTRACTOR,
  TRUCKING,
  AUTO_REPAIR,
  USED_CARS,
  TOWING,
  RESTAURANT,
  HOTEL,
  RETAIL,
  JEWELRY,
  CAR_WASH,
  LANDSCAPING,
  SCRAP,
  SERVICE,
  STORAGE,
  GENERAL,
];

// The engine's industry text, matched in order: the first rule that fits wins.
const INDUSTRY_RULES: [RegExp, Playbook][] = [
  [/jewel/i, JEWELRY],
  [/tow/i, TOWING],
  [/secondhand dealer.*auto|used car|auto (dealer|sales)/i, USED_CARS],
  [/car ?wash/i, CAR_WASH],
  [/landscap|lawn|snow/i, LANDSCAPING],
  [/scrap|recycl|salvage/i, SCRAP],
  [/storage|warehouse/i, STORAGE],
  [/hotel|motel|inn\b|lodging/i, HOTEL],
  [/restaurant|food|pizza|deli|cafe|bakery|bar\b|grill|catering/i, RESTAURANT],
  [/truck|freight|haul|carrier|transport|logistic/i, TRUCKING],
  [/auto|garage|mechanic|collision|body shop|tire/i, AUTO_REPAIR],
  [
    /contract|construct|improvement|plumb|electric|roof|hvac|remodel|renovat|paint|mason|concrete|carpent|labor provider/i,
    CONTRACTOR,
  ],
  [/store|shop|retail|boutique|electronics|appliance dealer/i, RETAIL],
  [/service|laundry|clean|repair/i, SERVICE],
];

const BY_TYPE: Record<string, Playbook> = {
  fleet: TRUCKING,
  contractor: CONTRACTOR,
  auto: AUTO_REPAIR,
};

/**
 * The playbook for a lead: from its industry text first (it's the more specific of the two), then
 * from its lead type, else the general one. "Garage & Parking Lot" is parking, not repair.
 */
export function playbookFor(industry: string | null | undefined, type: string | null): Playbook {
  const text = (industry ?? "").trim();
  if (/parking/i.test(text)) return GENERAL;
  for (const [re, book] of INDUSTRY_RULES) if (re.test(text)) return book;
  return (type && BY_TYPE[type]) || GENERAL;
}

export function seasonOf(date: Date): Season {
  const m = date.getMonth(); // 0 = January
  if (m === 11 || m <= 1) return "winter";
  if (m <= 4) return "spring";
  if (m <= 7) return "summer";
  return "fall";
}

// States where winter rarely brings snow and ice to most of the population.
const WARM_STATES = new Set([
  "FL",
  "TX",
  "AZ",
  "CA",
  "LA",
  "HI",
  "NV",
  "GA",
  "SC",
  "AL",
  "MS",
  "PR",
  "NM",
]);
export const warmWinter = (state: string | null | undefined) =>
  WARM_STATES.has((state ?? "").trim().toUpperCase());

/** What is going on in their world right now: the season, adjusted for a warm-winter state. */
export function seasonNote(
  book: Playbook,
  date: Date,
  state: string | null | undefined,
): SeasonNote {
  const season = seasonOf(date);
  if (season === "winter" && book.warmWinter && warmWinter(state)) return book.warmWinter;
  return book.seasons[season];
}

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export type SmartSignal = { signal_type?: string; signal_date?: string; detail?: string };

export type SmartLead = {
  book: Playbook;
  month: string;
  now: SeasonNote;
  /** what this lead's own records add, newest first */
  timing: string[];
  /** where this lead most likely sits on the 5 levels, and the move that takes it up one */
  level: { n: number; name: string; move: string };
  opener: string;
};

const daysBetween = (from: string, to: Date) => {
  const t = Date.parse(`${from.slice(0, 10)}T12:00:00Z`);
  return Number.isFinite(t) ? Math.floor((to.getTime() - t) / 86_400_000) : null;
};

/** What a lead's records mean for timing: a recent permit, the renewal window on an advance. */
export function timingFrom(signals: unknown, today: Date): string[] {
  if (!Array.isArray(signals)) return [];
  const out: string[] = [];
  const list = (signals as SmartSignal[]).filter((s) => s && typeof s === "object");
  const newest = (type: string) =>
    list
      .filter((s) => s.signal_type === type && typeof s.signal_date === "string")
      .sort((a, b) => String(b.signal_date).localeCompare(String(a.signal_date)))[0];

  const ucc = newest("mca_ucc");
  if (ucc?.signal_date) {
    const d = daysBetween(ucc.signal_date, today);
    if (d !== null && d >= 0) {
      if (d < 90)
        out.push(
          `A funder filed on them ${d} days ago: the advance is new. Don't push more money now; ask how it's going and call back closer to day 90.`,
        );
      else if (d <= 270)
        out.push(
          `A funder filed on them ${d} days ago, so the advance is likely about half paid down. That's when owners renew, add to it or switch funders: ask what their payback looks like now.`,
        );
      else
        out.push(
          `Their last advance on record is ${d} days old, so it's probably paid off or renewed. Ask how it went and what they'd do differently.`,
        );
    }
  }
  const permit = newest("nyc_permit");
  if (permit?.signal_date) {
    const d = daysBetween(permit.signal_date, today);
    if (d !== null && d >= 0 && d <= 45)
      out.push(
        `They pulled a building permit ${d} days ago${permit.detail ? ` (${permit.detail})` : ""}. The job is starting now, and that's when materials and crew get paid before the customer does.`,
      );
  }
  return out;
}

const LEVELS = [
  {
    n: 1,
    name: "Unaware",
    move: "Find the need first. Ask where extra cash would go this month; don't pitch yet.",
  },
  {
    n: 2,
    name: "Aware",
    move: "They know how it works. Show how fast it funds and how it's paid back from sales, and what's different from last time.",
  },
];

/** The cheat sheet for one lead, as of a date (today in the browser). */
export function smartLead(
  lead: {
    industry?: string | null;
    city?: string | null;
    state?: string | null;
    signals?: unknown;
    owner?: string | null;
  },
  type: string | null,
  today: Date,
): SmartLead {
  const book = playbookFor(lead.industry, type);
  const now = seasonNote(book, today, lead.state);
  const tookAdvance =
    Array.isArray(lead.signals) &&
    (lead.signals as SmartSignal[]).some((s) => s && s.signal_type === "mca_ucc");
  const level = tookAdvance ? LEVELS[1]! : LEVELS[0]!;
  const first = (lead.owner ?? "").trim().split(/\s+/)[0] ?? "";
  const where = (lead.city ?? "").trim();
  const hi = first ? `Hi ${first}, ` : "Hi, ";
  // What Lamp does comes second, within about six seconds. The town is a plain fact (the rep is
  // calling around it), not a claim about who Lamp has helped there.
  const calling = where ? `, and I'm calling a few around ${where} today` : "";
  const opener = `${hi}this is [your name] with Lamp. We help ${book.plural} find working capital${calling}. ${now.say} ${now.ask}`;
  return {
    book,
    month: MONTHS[today.getMonth()]!,
    now,
    timing: timingFrom(lead.signals, today),
    level,
    opener,
  };
}
