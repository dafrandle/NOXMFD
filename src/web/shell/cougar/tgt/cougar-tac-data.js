// What the COUGAR layout's TAC page knows about an enemy beyond its contact in the telemetry frame,
// and the weapon part of its threat score. Pure: no DOM, so cougar-tac-data.test.js pins it in Node.
//
// Two sources:
//   the plugin  the frame's "tac" block (src/plugin/Telemetry/CougarTacData.cs). Its collectors are
//               stubs and nothing sends the block yet, so every value reads as null: NO DATA.
//   TYPES       what each type of unit usually carries. MISSILES says how far and how fast those fly.
// They are never mixed: contact() is the plugin's answer only, so a null there tells TAC to use its
// fallback. Once a stub is filled in, TAC uses the real value without a change here. How soon a
// missile would arrive always comes from MISSILES, so one that isn't there can't be scored.
(function (root) {
  // The plugin's values: key in the frame's "tac" block (CougarTacWire.Json), and what it must be.
  const FIELDS = {
    missiles: ['msl', 'names'],     // the missiles it carries against aircraft, [] = none
    gun:     ['gun', 'boolean'],    // has a gun that can hit an aircraft
    radar:   ['radar', 'boolean'],  // carries a radar
    sight:   ['sight', 'number'],   // how far away it can be seen by eye, meters
    clear:   ['clear', 'boolean'],  // nothing blocks the view to its last known position
    speed:   ['spd', 'number'],     // m/s
    closing: ['cls', 'number'],     // m/s toward the player, negative when separating
    alt:     ['alt', 'number'],     // altitude, meters
    seen:    ['seen', 'number'],    // seconds since the player's side last saw it
    jamming: ['jam', 'boolean'],    // is jamming the player now
  };

  // By the name in a contact's `t`: [longest-ranged weapon against aircraft, its maximum range in
  // meters, whether it also has a gun that can hit an aircraft, its other missiles against aircraft
  // if it has any]. null and 0 = no such weapon.
  // Read from the game's files (WeaponInfo.targetRequirements.maxRange) on 2026-12-24. A weapon counts
  // when the game rates it 0.6 or more against aircraft; the guns below that only count as `gun`.
  // EW-25 and UH-90 carry what the pilot chose. A type that isn't here (a mod, M12 Jackknife) has no data.
  const TYPES = {
    // Aircraft: the default loadout.
    'A-19 Brawler': ['IRM-S2', 10000, true],
    'Alkyon AB-4': ['IRM-S2', 10000, false],
    'C-75 Mercator': [null, 0, false],
    'CI-22 Cricket': ['IRM-S2', 10000, true],
    'EW-25 Medusa': ['MMR-S3', 15000, false],
    'FS-12 Revoker': ['AAM-29 Scythe', 35000, true, ['MMR-S3']],
    'FS-20 Vortex': ['AAM-29 Scythe', 35000, true, ['MMR-S3']],
    'KR-67 Ifrit': ['AAM-29 Scythe', 35000, true, ['IRM-S2']],
    'Q-4D Hammerhead': ['AAM-29 Scythe', 35000, false, ['IRM-S2']],
    'SAH-46 Chicane': ['IRM-S1', 5000, true],
    'SFB-81 Darkreach': [null, 0, false],
    'T/A-30 Compass': ['MMR-S3', 15000, true],
    'UH-90 Ibis': ['IRM-S1', 5000, true],
    'VL-49 Tarantula': ['IRM-S1', 5000, true],
    'VT-7 Vagrant': ['AAM-29 Scythe', 35000, true],
    // Vehicles.
    'AFV6 AA': ['IRM-S1', 5000, true],
    'AFV6 APC': [null, 0, true],
    'AFV6 AT': [null, 0, true],
    'AFV6 IFV': [null, 0, true],
    'AFV8 APC': [null, 0, true],
    'AFV8 IFV': [null, 0, true],
    'AFV8 Mobile Air Defense': ['IRM-S2', 10000, false],
    'AeroSentry SPAAG': ['30mm Cannon', 4000, true],
    'Boltstrike RAM45 Launcher': ['RAM-45', 15000, false],
    'FGA-57 Anvil': ['57mm Cannon', 5500, true],
    'HLT CEV': [null, 0, false],
    'HLT Fire Control': [null, 0, false],
    'HLT Flatbed': [null, 0, false],
    'HLT Fuel Tanker': [null, 0, false],
    'HLT Mobile Artillery': [null, 0, false],
    'HLT Munitions Truck': [null, 0, false],
    'HLT Nuclear TBM Launcher': [null, 0, false],
    'HLT Radar Truck': [null, 0, false],
    'HLT TBM Launcher': [null, 0, false],
    'HLT Tractor': [null, 0, false],
    'HLT-CRAM': ['20mm Rotary Cannon', 3000, true],
    'HLT-HEL': [null, 0, false],
    'Hexhound GMG': [null, 0, false],
    'Hexhound SAM': ['IRM-S1', 5000, false],
    'LCV25 AA': ['IRM-S1', 5000, true],
    'LCV25 AT': [null, 0, true],
    'LCV45 Recon Truck': [null, 0, true],
    'Linebreaker APC': [null, 0, true],
    'Linebreaker IFV': [null, 0, true],
    'Linebreaker SAM': ['IRM-S2', 10000, false],
    'MSV Ballistic Missile Launcher': [null, 0, false],
    'MSV CRAM': ['20mm Rotary Cannon', 3000, true],
    'MSV Fire Control': [null, 0, false],
    'MSV Flatbed': [null, 0, false],
    'MSV Fuel Tanker': [null, 0, false],
    'MSV LADS': [null, 0, false],
    'MSV MLRS': [null, 0, false],
    'MSV MRAP': [null, 0, true],
    'MSV Munitions': [null, 0, false],
    'MSV Nuclear Ballistic Missile Launcher': [null, 0, false],
    'MSV R9 Stratolance Launcher': ['StratoLance R9', 50000, false],
    'MSV Radar': [null, 0, false],
    'MSV Tractor': [null, 0, false],
    'Radar Container': [null, 0, false],
    'Spearhead MBT': [null, 0, true],
    'StratoLance R9 Launcher': ['StratoLance R9', 50000, false],
    'T9K41 Boltstrike': ['RAM-45', 15000, false],
    'Type-12 MBT': [null, 0, true],
    // Ships.
    'Annex Class Carrier': ['RAM-45', 15000, true, ['IRM-S2']],
    'Argus Class Frigate': ['NL-98', 50000, true, ['IRM-S2']],
    'Cursor Class LFD': ['RAM-45', 15000, true],
    'Dynamo Class Destroyer': ['StratoLance R9', 50000, true, ['MMR-S3']],
    'Hyperion Class Carrier': ['RAM-45', 15000, true, ['MMR-S3']],
    'OTB-31 landing craft': ['IRM-S1', 5000, true],
    'Shard Class Corvette': ['RAM-45', 15000, true],
    'Surf Class Patrol Boat': ['IRM-S1', 5000, true],
    // Emplacements and defended buildings.
    '12.7mm MG Emplacement': [null, 0, true],
    '23mm AAA Emplacement': [null, 0, true],
    'AT-145 Emplacement': [null, 0, false],
    'Guard Tower': [null, 0, true],
    'IRM-S1 Emplacement': ['IRM-S1', 5000, false],
    'Infantry Bunker': [null, 0, true],
    'Pillbox': [null, 0, true],
    'Vehicle Depot': [null, 0, true],
  };

  // Seconds after launch at which the third column below gives a missile's distance.
  const FLIGHT = [5, 10, 15, 20, 30, 40, 60];
  // The missiles made for use against aircraft: [maximum range in meters, guidance as in the frame's mw,
  // meters flown at each FLIGHT time]. The distances are for a straight, level flight at 3 km altitude,
  // launched from rest. They come from the game's own flight model (Missile.ApplyAero and Motor.Thrust)
  // and its files, so a long burn counts, and so does the Scimitar's extra drag near and above Mach 1.
  const MISSILES = {
    'AAM-29 Scythe': [35000, 'ARH', [2100, 6800, 11500, 15700, 22800, 28600, 37600]],
    'AAM-36 Scimitar': [100000, 'ARH', [900, 2900, 5800, 9500, 18600, 29300, 52700]],
    'NL-98': [50000, 'ARH', [1700, 6300, 12000, 17300, 26900, 35400, 49900]],
    'RAM-45': [15000, 'SARH', [1000, 5500, 10300, 14600, 21800, 27600, 36400]],
    'StratoLance R9': [50000, 'SARH', [1700, 6200, 12400, 18100, 28200, 36900, 51200]],
    'IRM-S1': [5000, 'IR', [2400, 4500, 6000, 7300, 9100, 10400, 12100]],
    'IRM-S2': [10000, 'IR', [2700, 5400, 7400, 9100, 11800, 13800, 16700]],
    'MMR-S3': [15000, 'IR', [2900, 6900, 10000, 12500, 16400, 19400, 23700]],
    'AIR-2 Genie': [11000, 'Optical'],   // no type carries it by default, so nothing asks how it flies
  };

  // Points a second, distances in meters, speeds in m/s.
  const POINTS = { inRange: 9, unarmed: -6 };
  const EVADE = 20;         // seconds a pilot needs to react to a missile and then maneuver
  const GUN_RANGE = 1500;
  const GUN_REACT = 5;      // seconds to notice a gun and turn: closing speed makes its range that much longer

  const list = function (v) { return Array.isArray(v) ? v : []; };
  const ok = function (v, type) {
    if (type === 'names') return Array.isArray(v) && v.every(function (n) { return typeof n === 'string'; });
    return typeof v === type && (type !== 'number' || Number.isFinite(v));
  };

  // Reads one frame.
  function read(frame) {
    const tac = (frame && frame.tac) || {};
    const sent = new Map(list(tac.c).filter(Boolean).map(function (c) { return [c.id, c]; }));

    // What the plugin says about a contact ({id} from the frame): every key of FIELDS, null = NO DATA.
    function contact(c) {
      const live = sent.get(c.id) || {}, out = {};
      Object.keys(FIELDS).forEach(function (name) {
        out[name] = ok(live[FIELDS[name][0]], FIELDS[name][1]) ? live[FIELDS[name][0]] : null;
      });
      return out;
    }

    // The missiles flying at the player: {id, x, z, by, weapon}. `by` is null when the shooter isn't
    // known. The frame's own `mw` list still has every missile when this one is empty.
    const missiles = list(tac.m).filter(function (m) { return m && ok(m.x, 'number') && ok(m.z, 'number'); }).map(function (m) {
      return { id: m.id, x: m.x, z: m.z, by: ok(m.by, 'number') ? m.by : null, weapon: m.n || null };
    });
    return { contact: contact, missiles: missiles };
  }

  // What a type usually carries, or null when TYPES doesn't have it. `sub` is the game's own category, when
  // known: a radar that TYPES doesn't have, such as a radar station, carries nothing.
  function typical(name, sub) {
    const has = Object.prototype.hasOwnProperty.call(TYPES, name);
    if (!has && sub !== 'RDR' && !/radar/i.test(name)) return null;
    const row = has ? TYPES[name] : [null, 0, false], missiles = MISSILES[row[0]] ? [row[0]].concat(row[3] || []) : [];
    return { weapon: row[0], maxRange: row[1], gun: row[2], missiles: missiles };
  }

  // Seconds until a missile launched now would hit, or null if it wouldn't within a minute. Closing
  // speed counts from the launch on, whoever of the two is flying it: that's exact for a launcher that
  // stands still, and makes a missile 5 to 25% too fast when an aircraft fires it while flying at you.
  function flightTime(missile, distance, closing) {
    const flown = MISSILES[missile] && MISSILES[missile][2];
    if (!flown) return null;
    let t0 = 0, d0 = 0;
    for (let i = 0; i < FLIGHT.length; i++) {
      const t1 = FLIGHT[i], d1 = flown[i] + (closing || 0) * t1;
      if (d1 >= distance) return d1 > d0 ? t0 + (t1 - t0) * Math.max(0, distance - d0) / (d1 - d0) : t1;
      t0 = t1; d0 = d1;
    }
    return null;
  }

  // Whether an aircraft contact points away from the player, so that it would have to turn before it
  // could launch. `own` is the player's {x, z}. A stale contact may have turned since, so it never does.
  function facingAway(c, own) {
    if (c.c !== 'a' || c.st || !ok(c.h, 'number')) return false;
    const off = Math.atan2(own.x - c.x, own.z - c.z) * 180 / Math.PI - c.h;
    return Math.abs(((off % 360) + 540) % 360 - 180) > 90;
  }

  // The weapon part of a threat score. `known` is contact()'s answer, `name` the contact's `t`,
  // `distance` in meters, `closing` in m/s (0 when not known), `away` is facingAway()'s answer, `sub` as for
  // typical(). Returns {points, time, inRange}:
  //   points   the most that any of its weapons earns. A missile earns POINTS.inRange when it would
  //            arrive within EVADE seconds, because there's no time left to react and maneuver. Beyond
  //            that the points drop with the square of the time: a quarter at twice EVADE. Beyond its
  //            maximum range it earns nothing. A gun earns all of them within its range, or nothing.
  //            `unarmed` when it has no weapon against aircraft, and 0 when nothing is known about its weapons.
  //            An aircraft facing away earns nothing for its missiles, only for a gun. Otherwise every
  //            fighter that has turned for home would stay a threat.
  //   time     seconds until its fastest missile would arrive, or null
  //   inRange  whether it earns all the points
  // Beyond EVADE seconds, a shooter becomes a threat by acting: tracking, locking or firing, which the
  // rest of the score covers at any distance. Counting every missile that can reach the player would
  // list every fighter on the map.
  // The no-escape range isn't used on purpose: it says whether you can outrun a missile, and at the
  // distances that matter you defeat one by maneuvering, which takes time.
  function weaponPoints(known, name, distance, closing, away, sub) {
    const usual = typical(name, sub);
    const gun = known.gun !== null ? known.gun : usual ? usual.gun : null;
    const result = function (points, time) { return { points: points, time: time, inRange: points === POINTS.inRange }; };
    // A gun reaches GUN_RANGE, and an air defense gun, which has its own row in TYPES, its maximum range.
    const missiles = known.missiles !== null ? known.missiles : usual ? usual.missiles : null;
    const own = usual && usual.weapon && !usual.missiles.length && known.gun !== false ? usual.maxRange : 0;
    const reach = Math.max(own, gun ? GUN_RANGE : 0);
    const time = (missiles || []).filter(function (m) { return !away && MISSILES[m] && distance <= MISSILES[m][0]; })
      .map(function (m) { return flightTime(m, distance, closing); })
      .reduce(function (best, t) { return t !== null && (best === null || t < best) ? t : best; }, null);
    if (reach && distance <= reach + (closing || 0) * GUN_REACT) return result(POINTS.inRange, time);
    if (time !== null) return result(POINTS.inRange * Math.min(1, Math.pow(EVADE / time, 2)), time);
    // Unarmed takes an answer about both: a gap isn't "none".
    return result(missiles !== null && !missiles.length && gun !== null && !reach ? POINTS.unarmed : 0, null);
  }

  const api = { FIELDS: FIELDS, TYPES: TYPES, MISSILES: MISSILES, POINTS: POINTS, FLIGHT: FLIGHT, EVADE: EVADE, GUN_RANGE: GUN_RANGE,
                GUN_REACT: GUN_REACT, read: read, typical: typical, flightTime: flightTime, facingAway: facingAway, weaponPoints: weaponPoints };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CougarTacData = api;
})(typeof self !== 'undefined' ? self : this);
