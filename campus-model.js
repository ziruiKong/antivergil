/*
 * Columbia Morningside Heights axonometric model.
 * Building footprints and road geometry are projected from their real
 * latitude/longitude coordinates; landmark details are added in SVG.
 */
(function () {
  const BOUNDS = {
    north: 40.81065,
    south: 40.80545,
    west: -73.9649,
    east: -73.9591,
  };
  const VIEW = { width: 1500, height: 960, centerX: 750, centerY: 451 };
  const ROTATION_STEP = 15;
  const LANDMARKS = [
    {
      name: "Broadway Gate",
      label: "Broadway Gate",
      subtitle: "West entrance · College Walk",
      lat: 40.807987,
      lng: -73.963801,
      kind: "gate",
      labelOffset: [-74, -42],
      description: "The ceremonial western threshold where College Walk meets Broadway, framed by stone piers and ornamental ironwork.",
    },
    {
      name: "Low Memorial Library",
      label: "Low Library",
      subtitle: "Rotunda · 1897",
      kind: "low",
      labelOffset: [48, -74],
      description: "The granite centerpiece of the original campus plan, crowned by its monumental dome and reached through broad ceremonial steps.",
    },
    {
      name: "Alma Mater",
      label: "Alma Mater",
      subtitle: "Sculpture · Daniel Chester French",
      lat: 40.8078056,
      lng: -73.962156,
      kind: "statue",
      labelOffset: [-96, 14],
      description: "The bronze Alma Mater stands on the centerline of the south steps of Low Library.",
    },
    {
      name: "Butler Library",
      label: "Butler Library",
      subtitle: "South campus · 1934",
      kind: "butler",
      labelOffset: [22, 34],
      description: "The long colonnaded library facade closes the south side of the central campus and anchors the main undergraduate library.",
    },
    {
      name: "Saint Paul's Chapel",
      label: "St. Paul's Chapel",
      subtitle: "Chapel · 1907",
      kind: "chapel",
      labelOffset: [-108, 50],
      description: "A domed chapel and one of the clearest secondary landmarks on the eastern half of campus.",
    },
    {
      name: "Pupin Hall",
      label: "Pupin Hall",
      subtitle: "Physics · 1927",
      kind: "pupin",
      labelOffset: [62, -42],
      description: "The physics building where key early research on the Compton effect took place.",
    },
    {
      name: "Earl Hall",
      label: "Earl Hall",
      subtitle: "Religious life · 1902",
      kind: "earl",
      labelOffset: [-58, -34],
      description: "A small classical building near the western quadrangle, marked here with its tower-like entrance bay.",
    },
    {
      name: "Amsterdam Gate",
      label: "Amsterdam Gate",
      subtitle: "East entrance · College Walk",
      lat: 40.8068316,
      lng: -73.9610565,
      kind: "gate",
      labelOffset: [26, 48],
      description: "The eastern gate closes College Walk at Amsterdam Avenue, opposite the Broadway entrance.",
    },
  ];
  const LANDMARK_BY_NAME = new Map(LANDMARKS.map((item) => [item.name, item]));
  // NYC Open Data (5zhs-2jue), matched to OSM by footprint overlap. Heights are in meters.
  const CITY_ROOF_HEIGHTS = {
    271585091: 46.9, 271585096: 27.4, 271585099: 27.1, 271585100: 27.1, 271585101: 17.9, 271585102: 15.1,
    271585103: 17.8, 271585105: 21.8, 271585106: 17.8, 271585107: 14.7, 271585109: 14.8, 271585110: 17.8,
    271585111: 14.8, 271585112: 15.5, 271585114: 27.4, 271585115: 27.7, 271585116: 18.2, 271585117: 14.8,
    271585118: 17, 271585119: 14.8, 271585120: 17.1, 271585121: 15.2, 271585122: 17, 271585123: 18.7,
    271585124: 16.8, 271585125: 17.5, 271585126: 16.7, 271585127: 17.3, 271585128: 16.1, 271585129: 17.7,
    271585130: 16.1, 271585131: 17.8, 271585132: 16.1, 271585133: 17.8, 271585141: 17.8, 271585143: 55,
    271585144: 29.8, 271916914: 38.2, 271916929: 7.2, 271917055: 43, 271917086: 44.1, 271917090: 36.9,
    271921501: 22.2, 271921508: 21.1, 271921510: 19.1, 271921517: 35.5, 274982902: 41.1, 274982919: 42.7,
    274982920: 42.4, 274985931: 58.3, 274985932: 26.6, 274985933: 30.2, 274985934: 30.2, 274985935: 31.7,
    274985936: 34.4, 274985937: 34.6, 274985938: 37.7, 274985939: 37.9, 274985940: 37.7, 274985941: 37.3,
    274985947: 44.6, 274985948: 44.2, 274985950: 41.5, 274985952: 40.9, 274985953: 20.4, 274985956: 59.7,
    274985961: 26.9, 274985963: 58.5, 274985964: 5.4, 274985965: 20.3, 274995718: 33.8, 274995720: 13,
    274995721: 37.1, 274995723: 31.2, 274995724: 39, 274995725: 31, 274995726: 18.7, 274995727: 33.5,
    274995729: 49.1, 274995730: 26.9, 274995731: 32.6, 274995733: 31.1, 274995734: 38.1, 274995736: 44.9,
    274995737: 25.8, 274995738: 20.4, 274995740: 22.2, 274995742: 20.1, 274995744: 19.8, 274995746: 19.8,
    274995748: 14.2, 274995750: 34.1, 274995753: 47.2, 274995755: 25.6, 274995757: 40.9, 274995760: 26.2,
    274995762: 69.5, 274995764: 64.3, 274995765: 29, 274995766: 20.9, 274995768: 35.3, 274995769: 50.3,
    274995770: 29.9, 274995779: 32.1, 274995785: 45.7, 274995787: 25.2, 274995789: 25.6, 274996136: 21.5,
    274996137: 23.8, 723008687: 12.7, 738973811: 26.5, 738973812: 47.9,
  };
  // NYC Pupin Hall footprint, with survey vertices simplified to 0.65 m for rendering.
  const CITY_FOOTPRINTS = {
    738973812: [
      [40.8098751, -73.9611154],
      [40.8098008, -73.9611692],
      [40.8098607, -73.9613124],
      [40.8098871, -73.9612933],
      [40.8099291, -73.9613939],
      [40.8099113, -73.9614068],
      [40.8098832, -73.9613394],
      [40.8098633, -73.9613538],
      [40.8098915, -73.9614212],
      [40.8098761, -73.9614323],
      [40.8099146, -73.9615243],
      [40.8099676, -73.961486],
      [40.8100086, -73.961584],
      [40.8099859, -73.9616004],
      [40.8100452, -73.9617424],
      [40.8101952, -73.9616338],
      [40.8099545, -73.9610579],
      [40.8098751, -73.9611154],
    ],
  };
  // Diana Center's published seven stories conflict with the 5.4 m source value.
  const DIANA_CENTER_ID = 274985964;
  const DOME_BUILDINGS = /^(low (memorial )?library|st\.? paul.s chapel|saint paul.s chapel|earl hall)$/i;
  const LOW_LIBRARY_ID = 274995757;
  const ST_PAULS_CHAPEL_ID = 274995768;
  const BUTLER_LIBRARY_ID = 274995721;
  // NYC's 40.9 m roof height is taken from the Broadway grade; above Low's own terrace the
  // lantern stands about 33 m.
  const LOW_LIBRARY_HEIGHT = 33;
  // Building footprint and roof height from NYC BUILDING, BIN 1084846.
  const HAMILTON_HALL = { id: 1084846, name: 'Hamilton Hall', height: 30.1, poly: [
    [40.8065794, -73.9614450],
    [40.8065957, -73.9614836],
    [40.8066076, -73.9615118],
    [40.8066241, -73.9614997],
    [40.8066695, -73.9614665],
    [40.8068213, -73.9618260],
    [40.8069155, -73.9620489],
    [40.8069655, -73.9620123],
    [40.8070168, -73.9619748],
    [40.8070340, -73.9619622],
    [40.8070435, -73.9619553],
    [40.8067693, -73.9613061],
    [40.8067384, -73.9613287],
    [40.8066829, -73.9613693],
    [40.8065794, -73.9614450],
  ] };
  // Local axes follow College Walk and the Manhattan street grid. Offsets are in meters.
  const COLLEGE_WALK_ORIGIN = [40.8072178, -73.961974];
  const CAMPUS_RECT = [[-164,-157],[76,-157],[77,303],[-164,303]];
  // Streets are clipped to a wider box than the campus so the surrounding blocks sit on a full grid.
  const STREET_BOUNDS = { north: BOUNDS.north + .0035, south: BOUNDS.south - .0035, west: BOUNDS.west - .0045, east: BOUNDS.east + .0045 };
  const MODEL_STATE = {
    rotation: 69,
    pitch: 35,
    labels: true,
    roads: true,
    selected: "",
    zoom: 2,
    panX: 1.97,
    panY: 130.51,
    built: false,
    route: [],
  };
  const WALK_SPEED = 80; // meters per minute, an unhurried walk between classes.

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function escapeXml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function polygonCentroid(poly) {
    const [originLat, originLng] = poly[0];
    let area = 0;
    let lat = 0;
    let lng = 0;
    for (let index = 0; index < poly.length; index += 1) {
      const a = poly[index];
      const b = poly[(index + 1) % poly.length];
      const aLat = a[0] - originLat;
      const aLng = a[1] - originLng;
      const bLat = b[0] - originLat;
      const bLng = b[1] - originLng;
      const cross = aLng * bLat - bLng * aLat;
      area += cross;
      lat += (aLat + bLat) * cross;
      lng += (aLng + bLng) * cross;
    }
    if (area === 0) return poly[0];
    return [originLat + lat / (3 * area), originLng + lng / (3 * area)];
  }

  function normalizeBuildingName(value) {
    return String(value || "")
      .toLowerCase()
      .replace(/&/g, "and")
      .replace(/[^a-z0-9]/g, "");
  }

  function inBounds(lat, lng, padding = 0) {
    return lat > BOUNDS.south - padding && lat < BOUNDS.north + padding
      && lng > BOUNDS.west - padding && lng < BOUNDS.east + padding;
  }

  function pointInPolygon(lat, lng, poly) {
    let inside = false;
    for (let index = 0, previous = poly.length - 1; index < poly.length; previous = index++) {
      const yi = Number(poly[index].lat ?? poly[index][0]);
      const xi = Number(poly[index].lon ?? poly[index][1]);
      const yj = Number(poly[previous].lat ?? poly[previous][0]);
      const xj = Number(poly[previous].lon ?? poly[previous][1]);
      const intersects = ((yi > lat) !== (yj > lat))
        && (lng < (xj - xi) * (lat - yi) / ((yj - yi) || Number.EPSILON) + xi);
      if (intersects) inside = !inside;
    }
    return inside;
  }

  function offsetGeo(lat, lng, xMeters, yMeters) {
    return [
      lat + yMeters / 110540,
      lng + xMeters / (111320 * Math.cos(lat * Math.PI / 180)),
    ];
  }

  function geoDistanceMeters(aLat, aLng, bLat, bLng) {
    const x = (bLng - aLng) * 111320 * Math.cos((aLat + bLat) * Math.PI / 360);
    const y = (bLat - aLat) * 110540;
    return Math.hypot(x, y);
  }

  function campusOffset(east, north) {
    const [lat, lon] = offsetGeo(...COLLEGE_WALK_ORIGIN, 0.875 * east + 0.484 * north, -0.484 * east + 0.875 * north);
    return { lat, lon };
  }

  // College Walk and South Field sit at street level; Low Plaza rises one flight (3.4 m) and
  // Low's terrace a second (4.2 m). The platform stands above Broadway and Amsterdam on its edges.
  const LOW_TERRACE_BREAKS = [12,22,56,72];

  function campusElevation(lat,lng) {
    const [east,north] = campusMeters(lat,lng);
    if (east < -164.15 || east > 77.15 || north > 303.15) return 0;
    const lower = clamp((north-12)/10,0,1)*3.4;
    const upper = clamp((north-56)/16,0,1)*4.2;
    return lower + upper;
  }

  function campusArea(project, corners, elevation = 0) {
    const geometry = corners.flatMap(([east,north],index)=>{
      const [endEast,endNorth]=corners[(index+1)%corners.length];
      const breaks=LOW_TERRACE_BREAKS.filter((y)=>y>Math.min(north,endNorth) && y<Math.max(north,endNorth));
      if(endNorth<north) breaks.reverse();
      return [campusOffset(east,north),...breaks.map((y)=>campusOffset(east+(endEast-east)*(y-north)/(endNorth-north),y))];
    });
    return polygonPath(project,geometry,elevation);
  }

  function makeProjection(rotation, pitch) {
    const centerLat = (BOUNDS.north + BOUNDS.south) / 2;
    const centerLng = (BOUNDS.west + BOUNDS.east) / 2;
    const angle = rotation * Math.PI / 180;
    const pitchRadians = pitch * Math.PI / 180;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const depthScale = Math.sin(pitchRadians);
    const heightScale = Math.cos(pitchRadians);
    const metersPerLng = 111320 * Math.cos(centerLat * Math.PI / 180);
    const raw = (lat, lng) => {
      const x = (lng - centerLng) * metersPerLng;
      const y = (lat - centerLat) * 110540;
      return [x * cos - y * sin, -(x * sin + y * cos) * depthScale];
    };
    const corners = [
      raw(BOUNDS.south, BOUNDS.west),
      raw(BOUNDS.south, BOUNDS.east),
      raw(BOUNDS.north, BOUNDS.west),
      raw(BOUNDS.north, BOUNDS.east),
    ];
    const xs = corners.map((p) => p[0]);
    const ys = corners.map((p) => p[1]);
    const spanX = Math.max(...xs) - Math.min(...xs);
    const spanY = Math.max(...ys) - Math.min(...ys);
    const scale = Math.min(1050 / Math.max(1, spanX), 610 / Math.max(1, spanY));
    const offsetX = VIEW.centerX - ((Math.min(...xs) + Math.max(...xs)) / 2) * scale;
    const offsetY = VIEW.centerY - ((Math.min(...ys) + Math.max(...ys)) / 2) * scale;
    return (lat, lng, elevation = 0) => {
      const point = raw(lat, lng);
      return [
        point[0] * scale + offsetX,
        point[1] * scale + offsetY - elevation * scale * heightScale,
      ];
    };
  }

  function pointsAttr(points) {
    return points.map((point) => `${point[0].toFixed(1)},${point[1].toFixed(1)}`).join(" ");
  }

  function polygonPoints(project, poly, elevation = 0) {
    return pointsAttr(poly.map((point) => project(Number(point[0]), Number(point[1]), elevation)));
  }

  function pathForGeometry(project, geometry, elevation = 0) {
    return geometry.map((point, index) => {
      const p = project(Number(point.lat), Number(point.lon), elevation);
      return `${index ? "L" : "M"}${p[0].toFixed(1)} ${p[1].toFixed(1)}`;
    }).join(" ");
  }

  function clipGeometryRuns(geometry, bounds = BOUNDS) {
    const runs = [];
    let run = [];
    for (let index = 1; index < geometry.length; index += 1) {
      const a = geometry[index - 1];
      const b = geometry[index];
      let start = 0;
      let end = 1;
      for (const [coordinate, min, max] of [["lat", bounds.south, bounds.north], ["lon", bounds.west, bounds.east]]) {
        const delta = b[coordinate] - a[coordinate];
        if (delta === 0) {
          if (a[coordinate] < min || a[coordinate] > max) end = -1;
          continue;
        }
        const first = (min - a[coordinate]) / delta;
        const last = (max - a[coordinate]) / delta;
        start = Math.max(start, Math.min(first, last));
        end = Math.min(end, Math.max(first, last));
      }
      if (start >= end) {
        run = [];
        continue;
      }
      const at = (fraction) => ({
        lat: a.lat + (b.lat - a.lat) * fraction,
        lon: a.lon + (b.lon - a.lon) * fraction,
      });
      if (!run.length || start > 0) {
        run = [at(start)];
        runs.push(run);
      }
      run.push(at(end));
      if (end < 1) run = [];
    }
    return runs;
  }

  function geometryLengthMeters(geometry) {
    let length = 0;
    for (let index = 1; index < geometry.length; index += 1) {
      const a = geometry[index - 1];
      const b = geometry[index];
      const x = (Number(b.lon) - Number(a.lon)) * 111320 * Math.cos(Number(a.lat) * Math.PI / 180);
      const y = (Number(b.lat) - Number(a.lat)) * 110540;
      length += Math.hypot(x, y);
    }
    return length;
  }

  function polygonPath(project, poly, elevation = 0) {
    const points = poly.map((point) => {
      const lat = Number(point.lat ?? point[0]);
      const lon = Number(point.lon ?? point[1]);
      const p = project(lat, lon, elevation);
      return `${p[0].toFixed(1)} ${p[1].toFixed(1)}`;
    });
    return `M${points.join(" L")} Z`;
  }

  function drawFacade(project, a, b, height, levels, landmark, brick) {
    const length = geoDistanceMeters(...a, ...b);
    if (length < 8 || height < 9) return "";
    const bays = clamp(Math.round(length / 6), 2, 20);
    const floors = clamp(Math.round(levels || height / 4), 2, 18);
    const point = (fraction, elevation) => project(
      a[0] + (b[0] - a[0]) * fraction,
      a[1] + (b[1] - a[1]) * fraction,
      elevation,
    );
    const lines = [];
    for (let floor = 0; floor < floors; floor += 1) {
      const bottom = (floor + 0.24) * height / floors;
      const top = (floor + 0.73) * height / floors;
      for (let bay = 0; bay < bays; bay += 1) {
        const left = (bay + 0.32) / bays;
        const right = (bay + 0.68) / bays;
        const corners = [point(left, bottom), point(right, bottom), point(right, top), point(left, top)];
        lines.push("M" + pointsAttr(corners).replaceAll(" ", "L") + "Z");
      }
    }
    const windowStyle = brick
      ? 'fill="#3d3934" fill-opacity=".66" stroke="#dacbb2" stroke-opacity=".72" stroke-width=".42"'
      : `fill="#575b59" fill-opacity="${landmark ? ".25" : ".16"}"`;
    const windows = `<path d="${lines.join("")}" ${windowStyle} />`;
    const strip = (left, right, bottom, top) => `<polygon fill="#b7a68c" points="${pointsAttr([
      point(left,bottom), point(right,bottom), point(right,top), point(left,top),
    ])}" />`;
    const trim = [];
    if (brick) {
      const upperBand = height * .79;
      trim.push(strip(0,1,upperBand,height));
      const groups = Math.ceil(bays / 3);
      for (let index = 0; index <= groups; index += 1) {
        const division = Math.min(index * 3, bays) / bays;
        const halfWidth = .08 / bays;
        trim.push(strip(Math.max(0,division-halfWidth), Math.min(1,division+halfWidth), 0, upperBand));
      }
    }
    const bandLevels = brick ? [Math.min(1.1, height * .12), height - 1, ...(floors >= 5 ? [height * .77] : [])] : [height - 1];
    const cornice = bandLevels.map((level) => `<polyline points="${pointsAttr([point(0, level), point(1, level)])}" fill="none" stroke="${brick ? "#d3c3a7" : "#6e6e66"}" stroke-width="${brick ? ".85" : ".55"}" stroke-opacity=".78" />`).join("");
    return `<g aria-hidden="true" pointer-events="none">${trim.join("")}${windows}${cornice}</g>`;
  }

  function butlerFront(project, a, b, height, wing) {
    const point = (x,z) => project(a[0]+(b[0]-a[0])*x, a[1]+(b[1]-a[1])*x, z*height);
    const patch = (corners, fill, stroke = "none") => `<polygon points="${pointsAttr(corners.map(([x,z]) => point(x,z)))}" fill="${fill}" stroke="${stroke}" stroke-width=".38" />`;
    const panel = (x1,x2,z1,z2,fill,stroke) => patch([[x1,z1],[x2,z1],[x2,z2],[x1,z2]],fill,stroke);
    const arch = (x, width, bottom, spring, rise, fill) => {
      const crown = Array.from({length:9}, (_, index) => {
        const angle = Math.PI * index / 8;
        return [x + width * Math.cos(angle),spring + rise * Math.sin(angle)];
      });
      return patch([[x+width,bottom],...crown,[x-width,bottom]],fill);
    };
    const stone = "#d8ccb5";
    const shade = "#938673";
    const glass = "#393e3c";
    const details = [panel(0,1,.11,.16,shade),panel(0,1,.95,1,stone)];
    if (wing) {
      details.push(panel(.13,.87,.17,.93,"#8c6257"),arch(.5,.25,.19,.60,.16,stone),
        arch(.5,.18,.22,.60,.10,glass),panel(.28,.72,.79,.91,stone),
        panel(.34,.47,.81,.89,glass),panel(.53,.66,.81,.89,glass));
    } else {
      details.push(panel(.025,.975,.24,.80,glass),panel(0,1,.80,.86,shade),panel(0,1,.86,.90,stone),
        panel(.456,.544,0,.236,shade),panel(.472,.528,0,.197,glass),panel(.426,.574,.215,.252,stone));
      for (let index = 0; index < 14; index += 1) {
        const x = (index + .5) / 14;
        details.push(patch([[x-.012,.24],[x+.012,.24],[x+.009,.78],[x-.009,.78]],stone),
          panel(x-.015,x+.015,.234,.255,"#b9aa91"),
          panel(x-.014,x+.014,.767,.80,"#e5dac6"));
      }
    }
    return `<g aria-hidden="true" pointer-events="none">${details.join("")}</g>`;
  }

  function lowPortico(project, a, b, height) {
    const point = (x,z) => project(a[0]+(b[0]-a[0])*x,a[1]+(b[1]-a[1])*x,z*height);
    const panel = (x1,x2,z1,z2,fill) => `<polygon fill="${fill}" points="${pointsAttr([
      point(x1,z1),point(x2,z1),point(x2,z2),point(x1,z2),
    ])}"/>`;
    const detail = [panel(.025,.975,.075,.69,"#aaa397"),panel(.42,.58,.075,.54,"#44494b")];
    for (let bay=1;bay<9;bay+=1) {
      if (bay===4 || bay===5) continue;
      const x = .06 + bay*.098;
      detail.push(panel(x-.024,x+.024,.15,.31,"#616966"),panel(x-.024,x+.024,.43,.56,"#616966"));
    }
    for (let column=0;column<10;column+=1) {
      const x = .065 + column*.097;
      detail.push(panel(x-.019,x+.020,.077,.66,"#e0dacf"),
        panel(x+.012,x+.020,.10,.635,"#b6afa2"),
        panel(x-.023,x+.024,.077,.105,"#eee7d9"),
        panel(x-.025,x+.026,.635,.677,"#e9e1d3"));
    }
    detail.push(panel(0,1,.68,.715,"#8e887c"),panel(0,1,.715,.80,"#dbd3c4"),
      panel(0,1,.80,.826,"#9a9386"),panel(.04,.96,.826,.963,"#d5cec0"),
      panel(0,1,.963,1,"#b6b0a4"));
    return `<g aria-hidden="true" pointer-events="none">${detail.join("")}</g>`;
  }

  function drawDome(project, center, ring, height, rise, low = false, fit = low ? .94 : .8) {
    const local = ring.map(([lat, lng]) => [
      (lng - center[1]) * 111320 * Math.cos(center[0] * Math.PI / 180),
      (lat - center[0]) * 110540,
    ]);
    let clearance = Infinity;
    for (let index = 0; index < local.length; index += 1) {
      const [x, y] = local[index];
      const [nextX, nextY] = local[(index + 1) % local.length];
      const dx = nextX - x;
      const dy = nextY - y;
      const fraction = clamp(-(x * dx + y * dy) / (dx * dx + dy * dy || 1), 0, 1);
      clearance = Math.min(clearance, Math.hypot(x + fraction * dx, y + fraction * dy));
    }
    const radius = Math.min(low ? 17 : 13, clearance * fit);
    if (radius < 2) return [];
    // Low: a shallow spherical cap (saucer) springing straight off the drum.
    const tiers = low ? [[1,0],[.93,.32],[.8,.58],[.62,.78],[.41,.92],[.2,.98],[0,1]]
      : [[1,0],[1,.24],[.91,.51],[.69,.75],[.38,.91],[0,1]];
    const segments = 24;
    const circles = tiers.map(([size, elevation]) => Array.from({ length: segments }, (_, index) => {
      const angle = index * 2 * Math.PI / segments;
      const point = offsetGeo(...center, radius * size * Math.cos(angle), radius * size * Math.sin(angle));
      return [...project(...point, height + rise * elevation), height + rise * elevation];
    }));
    const panels = [];
    for (let tier = 0; tier < circles.length - 1; tier += 1) {
      for (let index = 0; index < segments; index += 1) {
        const next = (index + 1) % segments;
        const points = [circles[tier][index], circles[tier][next], circles[tier + 1][next], circles[tier + 1][index]];
        const [a, b, c] = points;
        if ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) >= 0) continue;
        const shade = Math.round(14 * Math.cos((index + 0.5) * 2 * Math.PI / segments - 2));
        panels.push(surface(points, `<polygon aria-hidden="true" pointer-events="none" stroke="#625f55" stroke-width=".38" points="${pointsAttr(points)}" fill="rgb(${(low ? 155 : 170) + shade} ${(low ? 158 : 194) + shade} ${(low ? 153 : 188) + shade})" />`));
      }
    }
    return panels;
  }

  /*
   * Facades are drawn as hundreds of small polygons. Runs of neighbouring polygons that share
   * every attribute but their points become one multi-part path: the picture is identical and
   * the document holds far fewer nodes, which keeps style recalculation on the page cheap.
   */
  const POLYGON_TAG = /<polygon\s+([^>]*?)\s*\/>/g;
  function compactMarkup(markup) {
    if (!markup || markup.indexOf("<polygon") === markup.lastIndexOf("<polygon")) return markup;
    let output = "";
    let cursor = 0;
    let run = null;
    const flush = () => {
      if (!run) return;
      output += run.parts.length === 1
        ? `<polygon points="${run.parts[0]}" ${run.rest}/>`
        : `<path d="${run.parts.map((points) => "M" + points.replace(/ /g, "L") + "Z").join("")}" ${run.rest}/>`;
      run = null;
    };
    for (const match of markup.matchAll(POLYGON_TAG)) {
      const between = markup.slice(cursor, match.index);
      const attrs = match[1];
      const points = attrs.match(/(?:^|\s)points="([^"]*)"/);
      if (!points || /\b(class|id|mask|transform)=/.test(attrs)) {
        flush();
        output += between + match[0];
        cursor = match.index + match[0].length;
        continue;
      }
      const rest = attrs.replace(points[0], "").trim();
      if (run && run.rest === rest && !between.trim()) {
        run.parts.push(points[1]);
      } else {
        flush();
        output += between;
        run = { rest, parts: [points[1]] };
      }
      cursor = match.index + match[0].length;
    }
    flush();
    return output + markup.slice(cursor);
  }

  function surface(points, markup, constantHeight) {
    markup = compactMarkup(markup);
    const [a,b,c] = points;
    let dx = 0;
    let dy = 0;
    if (constantHeight == null) {
      const determinant = (b[0]-a[0]) * (c[1]-a[1]) - (b[1]-a[1]) * (c[0]-a[0]);
      dx = ((b[2]-a[2]) * (c[1]-a[1]) - (c[2]-a[2]) * (b[1]-a[1])) / determinant;
      dy = ((b[0]-a[0]) * (c[2]-a[2]) - (c[0]-a[0]) * (b[2]-a[2])) / determinant;
    }
    const x = points.map((point) => point[0]);
    const y = points.map((point) => point[1]);
    return {
      points, markup, dx, dy, offset: (constantHeight ?? a[2]) - a[0]*dx - a[1]*dy,
      left: Math.min(...x), right: Math.max(...x), top: Math.min(...y), bottom: Math.max(...y),
    };
  }

  // At the same screen point, higher elevation is closer to the camera.
  function occlusionPolygon(front, back, tieBreak) {
    const dx = front.dx - back.dx;
    const dy = front.dy - back.dy;
    const margin = Math.abs(dx) + Math.abs(dy) < 1e-7 && tieBreak ? -.0001 : .0001;
    const offset = front.offset - back.offset - margin;
    const difference = ([x,y]) => x*dx + y*dy + offset;
    const vertices = [];
    let previous = front.points.at(-1);
    let previousDepth = difference(previous);
    for (const point of front.points) {
      const depth = difference(point);
      if ((previousDepth >= 0) !== (depth >= 0)) {
        const t = previousDepth / (previousDepth - depth);
        vertices.push([previous[0] + (point[0]-previous[0])*t, previous[1] + (point[1]-previous[1])*t]);
      }
      if (depth >= 0) vertices.push(point);
      previous = point;
      previousDepth = depth;
    }
    return vertices;
  }

  function renderBuildingSurfaces(models) {
    const surfaces = models.flatMap(({faces}) => faces);
    const masks = [];
    // Bucket surfaces by screen box so each one is only tested against its neighbours.
    const CELL = 24;
    const buckets = new Map();
    surfaces.forEach((surface, index) => {
      if (surface.occludes === false) return;
      for (let x = Math.floor(surface.left / CELL); x <= Math.floor(surface.right / CELL); x += 1) {
        for (let y = Math.floor(surface.top / CELL); y <= Math.floor(surface.bottom / CELL); y += 1) {
          const key = x * 4096 + y;
          if (!buckets.has(key)) buckets.set(key, []);
          buckets.get(key).push(index);
        }
      }
    });
    for (const [index,back] of surfaces.entries()) {
      const blockers = [];
      const nearby = new Set();
      for (let x = Math.floor(back.left / CELL); x <= Math.floor(back.right / CELL); x += 1) {
        for (let y = Math.floor(back.top / CELL); y <= Math.floor(back.bottom / CELL); y += 1) {
          for (const other of buckets.get(x * 4096 + y) || []) nearby.add(other);
        }
      }
      for (const otherIndex of [...nearby].sort((a,b) => a-b)) {
        const front = surfaces[otherIndex];
        if (front === back || front.left >= back.right || front.right <= back.left
          || front.top >= back.bottom || front.bottom <= back.top) continue;
        const polygon = occlusionPolygon(front, back, otherIndex > index);
        if (polygon.length < 3) continue;
        // One path holds every blocker; giving them all the same winding keeps overlaps solid.
        const area = polygon.reduce((sum, [x,y], at) => {
          const [nx,ny] = polygon[(at + 1) % polygon.length];
          return sum + x*ny - nx*y;
        }, 0);
        const ring = area < 0 ? [...polygon].reverse() : polygon;
        blockers.push("M" + pointsAttr(ring).replace(/ /g, "L") + "Z");
      }
      if (!blockers.length) continue;
      const id = `campus-surface-mask-${index}`;
      const x = back.left - 2;
      const y = back.top - 2;
      const width = back.right - back.left + 4;
      const height = back.bottom - back.top + 4;
      const bounds = `x="${x}" y="${y}" width="${width}" height="${height}"`;
      masks.push(`<mask id="${id}" maskUnits="userSpaceOnUse" ${bounds}><rect ${bounds} fill="#fff"/><path d="${blockers.join("")}" fill="#000"/></mask>`);
      back.markup = `<g mask="url(#${id})">${back.markup}</g>`;
    }
    // The drawing itself is baked into an image; what stays live is one light outline per
    // building, in front-to-back order, that carries hover, focus and selection.
    const art = `<defs>${masks.join("")}</defs>${models.map(({faces}) => faces.map(({markup}) => markup).join("")).join("")}`;
    const hitShape = (faces) => {
      const hull = convexHull(faces.flatMap(({points}) => points.map(([x,y]) => [x,y])));
      return hull.length >= 3 ? { markup: `<polygon class="campus-hit-shape" points="${pointsAttr(hull)}"/>`, depth: Math.max(...hull.map(([,y]) => y)) } : null;
    };
    const hitGroup = (name, tag, selected, inner, extra = "") => `<g class="campus-building-hit${selected ? " selected" : ""}${extra}" data-building="${escapeXml(name)}" data-building-tag="${escapeXml(tag)}">${inner}</g>`;
    const hits = models.map(({name,faces,node,landmark,selected,tag,hit}) => {
      if (!hit && !landmark && name === undefined) return null;
      const shape = hitShape(faces);
      if (!shape) return null;
      const markup = hit ? hitGroup(hit.name, hit.tag, selected, shape.markup + `<title>${escapeXml(hit.name + " · " + hit.tag)}</title>`, " campus-sculpture")
        : landmark ? `<g class="campus-model-pin ${selected ? "active" : ""}" data-campus-landmark="${escapeXml(landmark)}">${shape.markup}</g>`
        : hitGroup(name || "Building", tag || "Building", selected, shape.markup + node);
      return { markup, depth: hit ? shape.depth + 1e4 : shape.depth };
    }).filter(Boolean).sort((a,b) => a.depth - b.depth).map(({markup}) => markup).join("");
    return { art, hits };
  }

  function convexHull(points) {
    const sorted = [...points].sort((a,b) => a[0]-b[0] || a[1]-b[1]);
    if (sorted.length < 3) return sorted;
    const cross = (o,a,b) => (a[0]-o[0])*(b[1]-o[1]) - (a[1]-o[1])*(b[0]-o[0]);
    const lower = [], upper = [];
    for (const point of sorted) {
      while (lower.length >= 2 && cross(lower.at(-2), lower.at(-1), point) <= 0) lower.pop();
      lower.push(point);
    }
    for (const point of sorted.reverse()) {
      while (upper.length >= 2 && cross(upper.at(-2), upper.at(-1), point) <= 0) upper.pop();
      upper.push(point);
    }
    return [...lower.slice(0,-1), ...upper.slice(0,-1)];
  }

  // The baked image cannot see the page's style sheets: copy in every rule that names a class
  // the drawing uses. Rules are cached per class set.
  let bakedRules = { key: "", css: "" };
  function bakedStyleRules(markup) {
    const classes = new Set();
    for (const match of markup.matchAll(/class="([^"]+)"/g)) for (const name of match[1].split(/\s+/)) if (name) classes.add(name);
    const key = [...classes].sort().join(" ");
    if (bakedRules.key === key) return bakedRules.css;
    const rules = [];
    const visit = (list) => {
      for (const rule of list || []) {
        if (rule.cssRules && !rule.selectorText) {
          if (rule.media && !window.matchMedia(rule.media.mediaText).matches) continue;
          visit(rule.cssRules);
          continue;
        }
        const selector = rule.selectorText;
        if (!selector) continue;
        const names = selector.match(/\.[a-zA-Z0-9_-]+/g);
        if (names?.some((name) => classes.has(name.slice(1)))) rules.push(rule.cssText);
      }
    };
    for (const sheet of document.styleSheets) {
      try { visit(sheet.cssRules); } catch { /* cross-origin sheet */ }
    }
    bakedRules = { key, css: rules.join("\n") };
    return bakedRules.css;
  }

  let bakedUrl = "";
  function bakeCampusArt(markup, defs, frame) {
    const {left, top, width, height} = frame;
    const scale = MODEL_STATE.zoom;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${left.toFixed(1)} ${top.toFixed(1)} ${width.toFixed(1)} ${height.toFixed(1)}" width="${Math.round(width*scale)}" height="${Math.round(height*scale)}"><style>${bakedStyleRules(markup)}</style>${defs}${markup}</svg>`;
    const previous = bakedUrl;
    bakedUrl = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
    return { url: bakedUrl, previous };
  }


  function northwestFacade(project,a,b,height) {
    const length=geoDistanceMeters(...a,...b);
    if(length<9) return "";
    const point=(x,z)=>project(a[0]+(b[0]-a[0])*x,a[1]+(b[1]-a[1])*x,height*z);
    const panel=(left,right,low,high,fill)=>`<polygon points="${pointsAttr([
      point(left,low),point(right,low),point(right,high),point(left,high),
    ])}" fill="${fill}"/>`;
    const line=(coordinates,color,width)=>`<polyline points="${pointsAttr(coordinates.map(([x,z])=>point(x,z)))}"
      fill="none" stroke="${color}" stroke-width="${width}"/>`;
    const long=length>32;
    const start=long ? .08 : .075;
    const end=long ? .64 : .92;
    const bays=Math.max(4,Math.round(length*(end-start)/2.8));
    const floors=11;
    const detail=[panel(start,end,.17,.92,"#779a98"),panel(.04,.95,.025,.12,"#718d8e")];
    const glass=["#8cafaa","#9cb9b4","#729591","#a9c3bd","#628581"];
    for(let row=0;row<floors;row+=1) {
      const low=.17+.75*row/floors;
      const high=.17+.75*(row+1)/floors;
      for(let bay=0;bay<bays;bay+=1) {
        const left=start+(end-start)*bay/bays;
        const right=start+(end-start)*(bay+1)/bays;
        detail.push(panel(left,right,low,high,glass[(bay*7+row*11+Math.floor(row*bay/3))%glass.length]));
        detail.push(line([[left,low],[left,high]],"#b9c9c5",".40"));
      }
      detail.push(line([[start,high],[end,high]],"#bfccc8",".43"));
      if(long) detail.push(line([[end,high],[.97,high]],"#a7aaa2",".28"));
    }
    for(const [left,right,low,high] of long ? [[.65,.95,.17,.91],[.07,.91,.12,.17]] : [[.08,.92,.2,.86]]) {
      const segments=high-low>.4?3:1;
      for(let index=0;index<segments;index+=1) {
        const a=low+(high-low)*index/segments;
        const b=low+(high-low)*(index+1)/segments;
        detail.push(line(index%2?[[right,a],[left,b]]:[[left,a],[right,b]],"#dce0d7",".78"));
      }
    }
    return `<g aria-hidden="true" pointer-events="none">${detail.join("")}</g>`;
  }

  // Uris tower: pale concrete frame. Long faces carry tall fins with dark glass and a slim
  // mullion between each pair; a solid band caps the glass. End walls are blank concrete.
  function urisWindowWall(project,a,b,height) {
    const length=geoDistanceMeters(...a,...b);
    const point=(x,z)=>project(a[0]+(b[0]-a[0])*x,a[1]+(b[1]-a[1])*x,z*height);
    const panel=(a,b,c,d,fill)=>`<polygon points="${pointsAttr([point(a,c),point(b,c),point(b,d),point(a,d)])}" fill="${fill}"/>`;
    if(length<27) {
      // End wall: a shadow line under the cap and faint form-work joints.
      const parts=[panel(0,1,.925,.935,"#9fa39f")];
      for(let joint=1;joint<4;joint+=1) parts.push(panel(0,1,joint*.23-.002,joint*.23+.002,"#bfc2be"));
      return `<g aria-hidden="true" pointer-events="none">${parts.join("")}</g>`;
    }
    const left=.075, right=.925, low=.025, high=.9;
    const parts=[panel(left,right,low,high,"#46525a"),panel(left,right,high,high+.012,"#8e9592")];
    const floors=9;
    const fins=Math.round(length/2.6);
    for(let index=0;index<fins;index+=1) {
      const x=left+(right-left)*(index+.5)/fins;
      parts.push(panel(x-.0018,x+.0018,low,high,"#6f7c82"));
    }
    for(let floor=1;floor<floors;floor+=1) {
      const z=low+floor*(high-low)/floors;
      parts.push(panel(left,right,z-.005,z+.004,"#75828a"),panel(left,right,z+.004,z+.008,"#5a676f"));
    }
    for(let index=0;index<=fins;index+=1) {
      const x=left+(right-left)*index/fins;
      parts.push(panel(x-.0065,x+.004,low,high,"#d6d8d4"),panel(x+.004,x+.0085,low,high,"#a6aaa7"));
    }
    parts.push(panel(left-.006,left,low,high,"#9fa39f"),panel(right,right+.006,low,high,"#e0e1dd"));
    return `<g aria-hidden="true" pointer-events="none">${parts.join("")}</g>`;
  }

  // Uris base, pale stone. The long west wing has continuous ribbon windows; other walls have
  // punched windows with deep reveals, and long fronts a tall glazed entrance bay.
  function urisBaseWall(project,a,b,height) {
    const length=geoDistanceMeters(...a,...b);
    if(length<6) return "";
    const point=(x,z)=>project(a[0]+(b[0]-a[0])*x,a[1]+(b[1]-a[1])*x,z*height);
    const panel=(a,b,c,d,fill)=>`<polygon points="${pointsAttr([point(a,c),point(b,c),point(b,d),point(a,d)])}" fill="${fill}"/>`;
    const [ae]=campusMeters(...a), [be]=campusMeters(...b);
    const parts=[panel(0,1,.93,.95,"#a4a7a3"),panel(0,1,.95,1,"#d9dbd7"),panel(0,1,0,.045,"#9b9e9a")];
    if(Math.abs(ae-be)<1.5 && length>30) {
      for(let floor=0;floor<3;floor+=1) {
        const low=.14+floor*.26;
        parts.push(panel(.04,.96,low,low+.14,"#55616a"),panel(.04,.96,low+.14,low+.155,"#eeefeb"));
        const mullions=Math.round(length/1.6);
        for(let index=1;index<mullions;index+=1) {
          const x=.04+.92*index/mullions;
          parts.push(panel(x-.0022,x+.0022,low,low+.14,"#b9bdba"));
        }
      }
      return `<g aria-hidden="true" pointer-events="none">${parts.join("")}</g>`;
    }
    const entrance=length>30;
    const bays=Math.max(2,Math.round(length/3.4));
    for(let floor=0;floor<3;floor+=1) {
      const low=.13+floor*.27;
      for(let bay=0;bay<bays;bay+=1) {
        const mid=(bay+.5)/bays, half=.15/bays;
        if(entrance && Math.abs(mid-.5)<.07) continue;
        parts.push(panel(mid-half*1.25,mid+half*1.25,low-.02,low+.17,"#c9cbc6"),
          panel(mid-half,mid+half,low,low+.15,"#4f6a5e"),
          panel(mid-.0025,mid+.0025,low,low+.15,"#79a58c"),panel(mid-half,mid+half,low+.072,low+.078,"#79a58c"),
          panel(mid-half*1.1,mid+half*1.1,low-.012,low,"#eceeea"));
      }
    }
    if(entrance) {
      parts.push(panel(.445,.555,.04,.86,"#2f3a36"));
      for(let index=1;index<6;index+=1) parts.push(panel(.445+.11*index/6-.002,.445+.11*index/6+.002,.04,.86,"#6f9c82"));
      for(let row=1;row<8;row+=1) parts.push(panel(.445,.555,.04+row*.1-.003,.04+row*.1+.003,"#6f9c82"));
    }
    return `<g aria-hidden="true" pointer-events="none">${parts.join("")}</g>`;
  }

  // Low glass pyramid on the Uris base roof.
  function urisSkylight(project,east,north,half,z) {
    const corner=(x,y)=>{const {lat,lon}=campusOffset(east+x,north+y);return [...project(lat,lon,z),z];};
    const apexGeo=campusOffset(east,north);
    const apex=[...project(apexGeo.lat,apexGeo.lon,z+1.4),z+1.4];
    const ring=[corner(-half,-half),corner(half,-half),corner(half,half),corner(-half,half)];
    return ring.map((point,index)=>{
      const next=ring[(index+1)%4];
      const fill=index===0?"#8fa6ad":index===1?"#b4c6ca":"#7b9097";
      return surface([point,next,apex],`<polygon points="${pointsAttr([point,next,apex])}" fill="${fill}" stroke="#5d6e72" stroke-width=".3"/>`);
    });
  }

  // Rooftop screen of vertical louvres around Uris's mechanical floor.
  function urisLouvres(project,a,b,height) {
    const length=geoDistanceMeters(...a,...b);
    if(length<3) return "";
    const point=(x,z)=>project(a[0]+(b[0]-a[0])*x,a[1]+(b[1]-a[1])*x,z*height);
    const panel=(a,b,c,d,fill)=>`<polygon points="${pointsAttr([point(a,c),point(b,c),point(b,d),point(a,d)])}" fill="${fill}"/>`;
    const slats=Math.round(length/.9);
    const parts=[];
    for(let index=0;index<slats;index+=1) {
      const x=(index+.5)/slats;
      parts.push(panel(x-.18/slats,x+.18/slats,.04,.96,"#8f9593"));
    }
    return `<g aria-hidden="true" pointer-events="none">${parts.join("")}</g>`;
  }

  // Limestone classical wall: pilasters between tall windows, an attic row, a frieze and a cornice.
  // Used for Low's arms and the sides and back of Butler; the frieze carries small carved marks.
  function classicalBays(project,a,b,height,{frieze=false,bayWidth=5.5}={}) {
    const length=geoDistanceMeters(...a,...b);
    if(length<4 || height<3) return "";
    const point=(x,z)=>project(a[0]+(b[0]-a[0])*x,a[1]+(b[1]-a[1])*x,z*height);
    const panel=(x1,x2,z1,z2,fill)=>`<polygon points="${pointsAttr([point(x1,z1),point(x2,z1),point(x2,z2),point(x1,z2)])}" fill="${fill}"/>`;
    const stone="#e2d8c4", shade="#b3a68f", glass="#4b5050";
    const bays=clamp(Math.round(length/bayWidth),2,22);
    const parts=[panel(0,1,0,.07,shade),panel(0,1,.07,.085,stone)];
    for(let bay=0;bay<bays;bay+=1) {
      const left=bay/bays, right=(bay+1)/bays, mid=(left+right)/2, half=(right-left)*.24;
      parts.push(panel(mid-half,mid+half,.15,.6,glass),panel(mid-half*1.25,mid+half*1.25,.6,.64,stone));
      parts.push(panel(mid-half*.8,mid+half*.8,.68,.76,glass));
      parts.push(panel(left-.006,left+.006,.085,.8,bay ? stone : shade));
    }
    parts.push(panel(0,1,.8,.82,shade),panel(0,1,.82,.92,frieze ? "#e9e0cd" : stone));
    if(frieze) {
      const marks=Math.max(6,Math.round(length/1.6));
      for(let index=0;index<marks;index+=1) {
        if(index%7===6) continue;
        const x=(index+.3)/marks;
        parts.push(panel(x,x+.45/marks,.855,.885,"#8c8069"));
      }
    }
    parts.push(panel(0,1,.92,.95,shade),panel(0,1,.95,1,"#ece4d3"));
    return `<g aria-hidden="true" pointer-events="none">${parts.join("")}</g>`;
  }

  // A flat roof read from above: the parapet is the outer ring, the deck sits just inside it.
  function insetRoof(project, poly, z, fill, inset = .93) {
    const center = polygonCentroid(poly);
    const ring = poly.map(([lat,lon]) => [...project(center[0]+(lat-center[0])*inset, center[1]+(lon-center[1])*inset, z), z]);
    return surface(ring, `<polygon points="${pointsAttr(ring)}" fill="${fill}" stroke="#9b9384" stroke-width=".4"/>`, z);
  }

  function extrudePrism(project, building, center, height, className, landmark, brick, baseHeight = 0) {
    const { poly, name, levels } = building;
    const ring = poly[0][0] === poly.at(-1)[0] && poly[0][1] === poly.at(-1)[1] ? poly.slice(0, -1) : poly;
    const base = ring.map(([lat, lng]) => [...project(lat, lng, baseHeight),baseHeight]);
    const roof = ring.map(([lat, lng]) => [...project(lat, lng, height),height]);
    const area = base.reduce((sum, point, index) => {
      const next = base[(index + 1) % base.length];
      return sum + point[0] * next[1] - next[0] * point[1];
    }, 0);
    const faces = [];
    for (let index = 0; index < base.length; index += 1) {
      const next = (index + 1) % base.length;
      const dx = base[next][0] - base[index][0];
      if (Math.abs(dx) < .001 || dx * area >= 0) continue;
      const dy = base[next][1] - base[index][1];
      const fillClass = dx * dy < 0 ? "campus-block-side-a" : "campus-block-side-b";
      const points = [base[index], base[next], roof[next], roof[index]];
      const wall = `<polygon class="${className} ${fillClass}" points="${pointsAttr(points)}" />`;
      const facadeProject = baseHeight ? (lat,lng,z) => project(lat,lng,baseHeight+z) : project;
      const plinth = className.includes("low-plinth");
      const front = building.id === BUTLER_LIBRARY_ID && [1,3,9].includes(index);
      const lowFront = building.id === LOW_LIBRARY_ID && index === 12 && !plinth;
      const wallHeight = height-baseHeight;
      const detail = building.id === 274995764
        ? northwestFacade(facadeProject,ring[index],ring[next],wallHeight)
        : className.includes("uris-tower")
        ? urisWindowWall(facadeProject,ring[index],ring[next],wallHeight)
        : /uris-(cooling|fan|bulkhead)/.test(className) ? ""
        : className.includes("uris-equipment") ? urisLouvres(facadeProject,ring[index],ring[next],wallHeight)
        : className.includes(" uris") ? urisBaseWall(facadeProject,ring[index],ring[next],wallHeight)
        : plinth ? ""
        : lowFront ? lowPortico(facadeProject,ring[index],ring[next],wallHeight)
        : building.id === LOW_LIBRARY_ID ? classicalBays(facadeProject,ring[index],ring[next],wallHeight,{bayWidth:4.6})
        : front ? butlerFront(project, ring[index], ring[next], height, index !== 1)
        : building.id === BUTLER_LIBRARY_ID ? classicalBays(facadeProject,ring[index],ring[next],wallHeight,{frieze:true})
        : className.includes("butler-upper") ? classicalBays(facadeProject,ring[index],ring[next],wallHeight,{bayWidth:3.4})
        : drawFacade(facadeProject, ring[index], ring[next], wallHeight, Number(levels), landmark, brick);
      faces.push(surface(points, wall + detail));
    }
    const rim = brick
      ? `<polygon class="campus-roof-rim" points="${pointsAttr(roof)}" />`
      : "";
    const roofMarkup = `<polygon class="${className} campus-block-roof" points="${pointsAttr(roof)}" />${rim}`;
    const hasDome = name !== "Low Memorial Library" && DOME_BUILDINGS.test(name || "");
    const inside = hasDome && pointInPolygon(...center, ring.map(([lat, lon]) => ({ lat, lon })));
    const dome = inside ? drawDome(project, center, ring, height, building.height - height) : [];
    return [...faces, surface(roof, roofMarkup, height), ...dome];
  }

  function landmarkBuildingClass(name) {
    if (!LANDMARK_BY_NAME.has(name)) return "";
    return ` landmark ${LANDMARK_BY_NAME.get(name).kind}`;
  }

  const HIPPED_ROOF_BUILDINGS = new Set([
    274995725,274995731,274995733,274995734,274995737,274995755,
    274995760,274995765,274995779,274995789,
    // McKim, Mead & White blocks with copper hipped roofs; footprints that cannot fit one keep a flat roof.
    1084846,738973811,274995720,274995724,274995730,274995753,274995770,
  ]);

  function campusMeters(lat,lng) {
    const east = (lng-COLLEGE_WALK_ORIGIN[1])*111320*Math.cos(COLLEGE_WALK_ORIGIN[0]*Math.PI/180);
    const north = (lat-COLLEGE_WALK_ORIGIN[0])*110540;
    return [.875*east-.484*north,.484*east+.875*north];
  }

  function hippedRoof(project, poly, height) {
    const grid = poly.map(([lat,lng]) => campusMeters(lat,lng));
    const xs = grid.map(([x])=>x), ys = grid.map(([,y])=>y);
    const cx=(Math.min(...xs)+Math.max(...xs))/2, cy=(Math.min(...ys)+Math.max(...ys))/2;
    let w=(Math.max(...xs)-Math.min(...xs))/2-.45, d=(Math.max(...ys)-Math.min(...ys))/2-.45;
    const corners = () => [[cx-w,cy-d],[cx+w,cy-d],[cx+w,cy+d],[cx-w,cy+d]];
    const fits = () => corners().every(([x,y],index,ring) => {
      const [nx,ny]=ring[(index+1)%ring.length];
      return Array.from({length:9},(_,step)=>step/8).every((t)=>{
        const p=campusOffset(x+(nx-x)*t,y+(ny-y)*t);
        return pointInPolygon(p.lat,p.lon,poly);
      });
    });
    for(let attempt=0;attempt<7 && !fits();attempt+=1) { w-=.65;d-=.65; }
    if(Math.min(w,d)<3 || !fits()) return null;
    const rise=Math.min(3.1,Math.min(w,d)*.29);
    const vertex=([east,north],z)=>{
      const {lat,lon}=campusOffset(east,north);
      return [...project(lat,lon,z),z];
    };
    const eave=corners().map((point)=>vertex(point,height-rise));
    const ridgeHalf=Math.max(.2,Math.abs(w-d));
    const ridge=(w>=d ? [[cx-ridgeHalf,cy],[cx+ridgeHalf,cy]] : [[cx,cy-ridgeHalf],[cx,cy+ridgeHalf]])
      .map((point)=>vertex(point,height));
    const [a,b,c,dCorner]=eave;
    const [p,q]=ridge;
    const facets=w>=d ? [[a,b,q,p],[b,c,q],[c,dCorner,p,q],[dCorner,a,p]]
      : [[a,b,p],[b,c,q,p],[c,dCorner,q],[dCorner,a,p,q]];
    const fills=["#c4d6cf","#a9c1ba","#b6cec5","#d2dfd8"];
    return {rise, faces:facets.map((points,index)=>surface(points,
      `<polygon points="${pointsAttr(points)}" fill="${fills[index]}" stroke="#819c93" stroke-width=".48"/>`))};
  }

  // The raised terrace in front of Low, paved from College Walk up to the library.
  const LOW_TERRACE_PAVING = [[[-87,12],[-1,12],[-1,74],[-87,74]]];

  function distanceToSegment([x,y],[ax,ay],[bx,by]) {
    const dx = bx-ax, dy = by-ay;
    const t = clamp(((x-ax)*dx + (y-ay)*dy) / (dx*dx + dy*dy || 1), 0, 1);
    return [Math.hypot(x-ax-t*dx, y-ay-t*dy), [ax+t*dx, ay+t*dy]];
  }

  function nearestOnLine(point, line) {
    let best = [Infinity, null];
    for (let index = 1; index < line.length; index += 1) {
      const hit = distanceToSegment(point, line[index-1], line[index]);
      if (hit[0] < best[0]) best = hit;
    }
    return best;
  }

  function nearRing(point, ring, tolerance) {
    if (pointInPolygon(point[0], point[1], ring)) return true;
    const closed = [...ring, ring[0]];
    return nearestOnLine(point, closed)[0] <= tolerance;
  }

  /*
   * Footpaths come from OSM with their sidewalks filtered out, so many stop in the open.
   * Trim each path back, vertex by vertex, until both ends meet another path, a building,
   * a paved plaza or a street; a path that ends near a street is extended to the curb.
   * All distances are in campus-grid meters.
   */
  // Joining the path network is the slowest step of a redraw and its inputs only change
  // when the camera does, so the last result is reused.
  let walkNetworkCache = { key: "", runs: null };
  function connectWalkNetwork(walks, context) {
    const sum = (lines) => lines.reduce((total, line) => total + line.length + (line[0]?.[0] || 0), 0);
    const key = [
      walks.length, sum(walks.map((walk) => walk.geometry.map(({lat,lon}) => [lat*1e6+lon]))),
      context.streets.length, sum(context.streets.map(({line}) => line)),
      context.buildings.length, sum(context.buildings), context.paved.length, sum(context.paved),
    ].join("|");
    if (walkNetworkCache.key !== key) walkNetworkCache = { key, runs: joinWalkNetwork(walks, context) };
    return walkNetworkCache.runs;
  }

  function joinWalkNetwork(walks, {streets, buildings, paved}) {
    const PATH_TOLERANCE = 1.2;
    const BUILDING_TOLERANCE = 2.5;
    const CURB_REACH = 26;
    const runs = walks.map((walk) => ({
      ...walk,
      points: walk.geometry.map(({lat,lon}) => campusMeters(lat,lon)),
    }));
    // Street widths are drawn in screen units; about 1.5 of them make a meter.
    const curbs = streets.map(({line,width}) => ({line, half: width / 3}));
    const anchor = (run, point) => {
      if (buildings.some((ring) => nearRing(point, ring, BUILDING_TOLERANCE))) return {ok: true};
      if (paved.some((ring) => nearRing(point, ring, .8))) return {ok: true};
      for (const other of runs) {
        if (other === run || other.points.length < 2) continue;
        if (nearestOnLine(point, other.points)[0] <= PATH_TOLERANCE) return {ok: true};
      }
      let curb = null;
      for (const {line,half} of curbs) {
        const [distance, foot] = nearestOnLine(point, line);
        if (distance <= half + 1) return {ok: true};
        if (distance <= CURB_REACH && (!curb || distance < curb.distance)) {
          const scale = (distance - half) / distance;
          curb = {distance, ok: true, extend: [point[0] + (foot[0]-point[0])*scale, point[1] + (foot[1]-point[1])*scale]};
        }
      }
      return curb || {ok: false};
    };
    for (let changed = true; changed;) {
      changed = false;
      for (const run of runs) {
        const loop = run.points.length > 2
          && Math.hypot(run.points[0][0]-run.points.at(-1)[0], run.points[0][1]-run.points.at(-1)[1]) < .5;
        if (loop) continue;
        while (run.points.length >= 2 && !anchor(run, run.points[0]).ok) {
          run.points.shift();
          run.geometry = run.geometry.slice(1);
          changed = true;
        }
        while (run.points.length >= 2 && !anchor(run, run.points.at(-1)).ok) {
          run.points.pop();
          run.geometry = run.geometry.slice(0, -1);
          changed = true;
        }
        if (run.points.length < 2) run.points = [];
      }
    }
    const toGeo = ([east,north]) => campusOffset(east,north);
    return runs.filter((run) => run.points.length >= 2).map((run) => {
      const start = anchor(run, run.points[0]).extend;
      const end = anchor(run, run.points.at(-1)).extend;
      return {...run, geometry: [...(start ? [toGeo(start)] : []), ...run.geometry, ...(end ? [toGeo(end)] : [])]};
    });
  }

  /*
   * Walking graph, in campus-grid meters. Every path, step run and street is cut where it
   * crosses another or where one line ends on (or within a step of) another, so routes can
   * turn at every real junction. Steps cost a little more than level paving.
   */
  function buildWalkGraph(lines) {
    const segs=[];
    for (const {points,factor=1} of lines) {
      for (let index=1;index<points.length;index+=1) {
        const a=points[index-1], b=points[index];
        if (Math.hypot(b[0]-a[0],b[1]-a[1]) < .05) continue;
        segs.push({a,b,factor,cuts:[0,1]});
      }
    }
    const CELL=16, grid=new Map();
    segs.forEach((seg,index)=>{
      const x0=Math.floor((Math.min(seg.a[0],seg.b[0])-2)/CELL), x1=Math.floor((Math.max(seg.a[0],seg.b[0])+2)/CELL);
      const y0=Math.floor((Math.min(seg.a[1],seg.b[1])-2)/CELL), y1=Math.floor((Math.max(seg.a[1],seg.b[1])+2)/CELL);
      for (let x=x0;x<=x1;x+=1) for (let y=y0;y<=y1;y+=1) {
        const key=x+":"+y;
        if (!grid.has(key)) grid.set(key,[]);
        grid.get(key).push(index);
      }
    });
    const project=(point,seg)=>{
      const dx=seg.b[0]-seg.a[0], dy=seg.b[1]-seg.a[1];
      const t=clamp(((point[0]-seg.a[0])*dx+(point[1]-seg.a[1])*dy)/(dx*dx+dy*dy),0,1);
      const foot=[seg.a[0]+dx*t,seg.a[1]+dy*t];
      return {t,foot,distance:Math.hypot(point[0]-foot[0],point[1]-foot[1])};
    };
    const links=[];
    const seen=new Set();
    for (const list of grid.values()) {
      for (let i=0;i<list.length;i+=1) for (let j=i+1;j<list.length;j+=1) {
        const [first,second]=list[i]<list[j]?[list[i],list[j]]:[list[j],list[i]];
        const pair=first*1e6+second;
        if (seen.has(pair)) continue;
        seen.add(pair);
        const one=segs[first], two=segs[second];
        const ax=one.b[0]-one.a[0], ay=one.b[1]-one.a[1], bx=two.b[0]-two.a[0], by=two.b[1]-two.a[1];
        const den=ax*by-ay*bx;
        if (Math.abs(den)>1e-9) {
          const wx=two.a[0]-one.a[0], wy=two.a[1]-one.a[1];
          const u=(wx*by-wy*bx)/den, v=(wx*ay-wy*ax)/den;
          if (u>0 && u<1 && v>0 && v<1) { one.cuts.push(u); two.cuts.push(v); }
        }
        for (const [from,onto] of [[one,two],[two,one]]) {
          for (const end of [from.a,from.b]) {
            const hit=project(end,onto);
            if (hit.distance>1e-6 && hit.distance<1.8) { onto.cuts.push(hit.t); links.push([end,hit.foot,1]); }
          }
        }
      }
    }
    const nodes=new Map(), adjacency=new Map();
    const keyOf=([x,y])=>Math.round(x*2)+":"+Math.round(y*2);
    const link=(a,b,factor)=>{
      const ka=keyOf(a), kb=keyOf(b);
      if (ka===kb) return;
      if (!nodes.has(ka)) { nodes.set(ka,a); adjacency.set(ka,[]); }
      if (!nodes.has(kb)) { nodes.set(kb,b); adjacency.set(kb,[]); }
      const weight=Math.hypot(b[0]-a[0],b[1]-a[1])*factor;
      adjacency.get(ka).push([kb,weight]);
      adjacency.get(kb).push([ka,weight]);
    };
    for (const seg of segs) {
      const cuts=[...new Set(seg.cuts)].sort((a,b)=>a-b);
      const points=cuts.map((t)=>[seg.a[0]+(seg.b[0]-seg.a[0])*t,seg.a[1]+(seg.b[1]-seg.a[1])*t]);
      for (let index=1;index<points.length;index+=1) link(points[index-1],points[index],seg.factor);
    }
    for (const [a,b,factor] of links) link(a,b,factor);
    return {nodes,adjacency};
  }

  // Dijkstra from a set of entry nodes (with starting costs) to the cheapest of a set of exits.
  function shortestWalk(graph, sources, targets) {
    const best=new Map(), previous=new Map(), heap=[];
    const push=(item)=>{
      heap.push(item);
      for (let index=heap.length-1;index>0;) {
        const parent=(index-1)>>1;
        if (heap[parent][0]<=heap[index][0]) break;
        [heap[parent],heap[index]]=[heap[index],heap[parent]];
        index=parent;
      }
    };
    const pop=()=>{
      const top=heap[0], last=heap.pop();
      if (heap.length) {
        heap[0]=last;
        for (let index=0;;) {
          const left=index*2+1, right=left+1;
          let smallest=index;
          if (left<heap.length && heap[left][0]<heap[smallest][0]) smallest=left;
          if (right<heap.length && heap[right][0]<heap[smallest][0]) smallest=right;
          if (smallest===index) break;
          [heap[smallest],heap[index]]=[heap[index],heap[smallest]];
          index=smallest;
        }
      }
      return top;
    };
    for (const [key,cost] of sources) {
      if (!best.has(key) || cost<best.get(key)) { best.set(key,cost); push([cost,key]); }
    }
    let finish=null, finishCost=Infinity;
    while (heap.length) {
      const [cost,key]=pop();
      if (cost>best.get(key) || cost>=finishCost) continue;
      if (targets.has(key) && cost+targets.get(key)<finishCost) { finish=key; finishCost=cost+targets.get(key); }
      for (const [next,weight] of graph.adjacency.get(key) || []) {
        const total=cost+weight;
        if (total<(best.get(next) ?? Infinity)) { best.set(next,total); previous.set(next,key); push([total,next]); }
      }
    }
    if (!finish) return null;
    const keys=[finish];
    while (previous.has(keys[0])) keys.unshift(previous.get(keys[0]));
    return {points:keys.map((key)=>graph.nodes.get(key)), cost:finishCost};
  }

  // Where a stop joins the network: every node at its walls (its doors), or else the node
  // nearest its center. A stop beyond the drawn streets joins at the node closest to it.
  function walkEntries(graph, stop, visible) {
    const entries=new Map();
    if (stop.ring) {
      for (const [key,point] of graph.nodes) if (nearRing(point,stop.ring,3.5)) entries.set(key,0);
    }
    if (!entries.size) {
      const nearestNode=(accept)=>{
        let nearest=null, distance=Infinity;
        for (const [key,point] of graph.nodes) {
          if (!accept(point)) continue;
          const current=Math.hypot(point[0]-stop.point[0],point[1]-stop.point[1]);
          if (current<distance) { distance=current; nearest=key; }
        }
        return [nearest,distance];
      };
      let [nearest,distance]=nearestNode(()=>true);
      stop.offMap = !stop.ring && distance>60;
      // A class beyond the drawing leaves the map at the on-screen junction nearest to it.
      if (stop.offMap) [nearest,distance]=nearestNode(visible);
      if (nearest) entries.set(nearest, distance*1.25);
    }
    return entries;
  }

  function campusPoly(corners) {
    return corners.map(([east,north]) => {
      const {lat,lon} = campusOffset(east,north);
      return [lat,lon];
    });
  }

  function campusOctagon(east, north, radius) {
    return campusPoly(Array.from({length:8}, (_,index) => {
      const angle = (index + .5) * Math.PI / 4;
      return [east + radius * Math.cos(angle), north + radius * Math.sin(angle)];
    }));
  }

  // A pitched roof over a campus-grid rectangle; the ridge runs east-west or north-south.
  function gableRoof(project, [west,south,east,north], eave, ridge, alongEast) {
    const vertex = ([x,y],z) => {
      const {lat,lon} = campusOffset(x,y);
      return [...project(lat,lon,z),z];
    };
    const base = [[west,south],[east,south],[east,north],[west,north]].map((point) => vertex(point,eave));
    const winding = base.reduce((sum,a,index) => {
      const b = base[(index+1)%base.length];
      return sum + a[0]*b[1] - b[0]*a[1];
    },0);
    const facing = (from,to) => (base[to][0]-base[from][0]) * winding < 0;
    const midNorth = (south+north)/2, midEast = (west+east)/2;
    const [r1,r2] = alongEast
      ? [vertex([west,midNorth],ridge), vertex([east,midNorth],ridge)]
      : [vertex([midEast,south],ridge), vertex([midEast,north],ridge)];
    const [sw,se,ne,nw] = base;
    const slopes = alongEast ? [[sw,se,r2,r1],[ne,nw,r1,r2]] : [[se,ne,r2,r1],[nw,sw,r1,r2]];
    const gables = alongEast
      ? [[3,0,[nw,sw,r1]],[1,2,[se,ne,r2]]]
      : [[0,1,[sw,se,r1]],[2,3,[ne,nw,r2]]];
    const faces = slopes.map((points,index) => surface(points,
      `<polygon points="${pointsAttr(points)}" fill="${index ? "#a9c1ba" : "#c4d6cf"}" stroke="#819c93" stroke-width=".48"/>`));
    for (const [from,to,points] of gables) {
      if (!facing(from,to)) continue;
      faces.push(surface(points,
        `<polygon points="${pointsAttr(points)}" fill="#d8ccb5" stroke="#8c7d6a" stroke-width=".48"/>`));
    }
    return faces;
  }

  // Post-war and modern campus buildings that are not McKim's red brick and limestone.
  const CAMPUS_MATERIALS = {
    274995718: "concrete", // Alfred Lerner Hall
    274995722: "buff",     // Carman Hall
    274995726: "buff",     // Computer Science
    274995729: "concrete", // Fairchild Hall
    274995736: "concrete", // Schermerhorn Extension
    274995762: "dark",     // Mudd Hall
    274995769: "buff",     // Schapiro Center
    274985964: "terracotta", // Diana Center
  };
  // Morningside Heights blocks mix limestone and buff pre-war apartments with red and dark brick.
  const NEIGHBORHOOD_MATERIALS = ["limestone","buff","red","limestone","dark","buff","red","terracotta"];

  function buildingMaterial(building, onCampus) {
    if (CAMPUS_MATERIALS[building.id]) return CAMPUS_MATERIALS[building.id];
    if (onCampus) return "red";
    if (/barnard|milbank|brooks|hewitt|reid|sulzberger|altschul/i.test(building.name || "")) return "red";
    const seed = Math.abs(Number(building.id) || 0);
    return NEIGHBORHOOD_MATERIALS[(Math.imul(seed | 0, 2654435761) >>> 0) % NEIGHBORHOOD_MATERIALS.length];
  }

  function drawBuilding(project, building, selectedName, onCampus) {
    if (!building.poly || building.poly.length < 4) return null;
    const center = polygonCentroid(building.poly);
    const height = clamp(Number(building.height) || (Number(building.levels) || 3) * 3.3, 5, 90);
    const landmark = LANDMARK_BY_NAME.has(building.name);
    const selected = building.name === selectedName;
    // Every block, campus or neighbourhood, gets brick walls and a green-grey roof; only the
    // stone and glass landmarks keep their own materials.
    const brick = !/^(Low Memorial Library|Butler Library|Uris Hall|Northwest Corner Building)$/.test(building.name);
    const material = brick ? ` mat-${buildingMaterial(building, onCampus)}` : "";
    const className = `campus-block ${landmark ? "landmark" + landmarkBuildingClass(building.name) : onCampus ? "academic" : "context"}${brick ? " campus-brick" : ""}${material}${selected ? " selected" : ""}`;
    const walls = DOME_BUILDINGS.test(building.name || "") ? height * 0.70 : height;
    let faces;
    if (building.id === 274995764) {
      const roofBox=(west,south,east,north)=>({
        poly:[[west,south],[east,south],[east,north],[west,north]].map(([x,y])=>{
          const {lat,lon}=campusOffset(x,y);
          return [lat,lon];
        }),
      });
      const shell=className+" northwest";
      const towerTop=height-3.15;
      const outline={...building,poly:building.poly.filter((_,index)=>![3,10].includes(index))};
      faces=[
        ...extrudePrism(project,outline,center,towerTop,shell,landmark,false),
        ...extrudePrism(project,roofBox(-159,249,-145,294),center,height-1.25,shell+" northwest-rooftop",landmark,false,towerTop),
        ...[255,266,278,289].flatMap((y)=>extrudePrism(
          project,roofBox(-157,y-2,-150,y+2),center,height,shell+" northwest-rooftop",landmark,false,height-1.25,
        )),
      ];
    } else if (building.id === 274995776) {
      const box = (west,south,east,north,levels=0) => ({
        levels,
        poly:[[west,south],[east,south],[east,north],[west,north]].map(([x,y])=>{
          const {lat,lon}=campusOffset(x,y);
          return [lat,lon];
        }),
      });
      const base=height*.36;
      const towerTop=height*.88;
      const screenTop=height*.965;
      const shell=className+" uris";
      faces=[
        ...extrudePrism(project,{...building,levels:4},center,base,shell,landmark,false),
        ...extrudePrism(project,box(-71,187,-15,209),center,towerTop,shell+" uris-tower",landmark,false,base),
        ...extrudePrism(project,box(-67,192,-19,206),center,screenTop,shell+" uris-equipment",landmark,false,towerTop),
        // Cooling towers inside the louvred screen: a cased box with a round fan shroud on top.
        ...[-60,-52.5,-40.5,-33,-25].flatMap((x)=>[
          ...extrudePrism(project,box(x-3.3,195.6,x+3.3,202.4),center,height-1.1,shell+" uris-cooling",landmark,false,screenTop-.8),
          ...extrudePrism(project,{poly:campusOctagon(x,199,2.6)},center,height,shell+" uris-fan",landmark,false,height-1.1),
        ]),
        // Base roof: stair bulkheads and a pyramid skylight, as on the real deck.
        ...extrudePrism(project,box(-62,175,-56,180.5),center,base+2.6,shell+" uris-bulkhead",landmark,false,base),
        ...extrudePrism(project,box(-27,174.5,-21,179.5),center,base+2.2,shell+" uris-bulkhead",landmark,false,base),
        ...extrudePrism(project,box(-16,211,-11,216),center,base+2.4,shell+" uris-bulkhead",landmark,false,base),
        ...urisSkylight(project,-41,180,2.2,base),
      ];
    } else if (building.id === LOW_LIBRARY_ID) {
      // Greek-cross hall, a chamfered attic over the crossing, then a low drum under the saucer dome.
      const lower = { ...building, poly: building.poly.filter((_,index) => index !== 13) };
      const attic = {
        poly: campusPoly([[-56,84],[-31,84],[-25,90],[-25,116],[-31,122],[-56,122],[-62,116],[-62,90]]),
      };
      const rotundaCenter = polygonCentroid(attic.poly);
      const drum = { poly: campusOctagon(-43.5,103,15.2) };
      // Granite plinth, a cornice at 15 m with a parapet, corner pavilions around the crossing,
      // then a raised drum carrying a shallow saucer dome and a small lantern.
      const plinthTop = 1.6;
      const cornice = 15.2;
      const parapet = cornice + 1.1;
      const atticTop = parapet + 2.6;
      const domeBase = atticTop + 5;
      const lantern = 2.4;
      const pavilion = (east,north) => ({ poly: campusPoly([[east-4,north-4],[east+4,north-4],[east+4,north+4],[east-4,north+4]]) });
      faces = [
        ...extrudePrism(project,lower,center,plinthTop,className+" low-plinth",landmark,false),
        ...extrudePrism(project,lower,center,parapet,className,landmark,false,plinthTop),
        insetRoof(project,lower.poly,parapet,"#d9d2c4"),
        ...[[-29.5,117.5],[-29.5,88.5],[-57.5,88.5],[-57.5,117.5]].flatMap(([east,north]) =>
          extrudePrism(project,pavilion(east,north),rotundaCenter,parapet+2.2,className+" low-rotunda",landmark,false,parapet)),
        ...extrudePrism(project,attic,rotundaCenter,atticTop,className+" low-rotunda",landmark,false,parapet),
        ...extrudePrism(project,drum,rotundaCenter,domeBase,className+" low-rotunda",landmark,false,atticTop),
        ...drawDome(project,rotundaCenter,drum.poly,domeBase,height-domeBase-lantern,true),
        ...extrudePrism(project,{poly:campusOctagon(-43.5,103,2.1)},rotundaCenter,height,className+" low-rotunda",landmark,false,height-lantern-.6),
      ];
    } else if (building.id === ST_PAULS_CHAPEL_ID) {
      // Brick Latin cross: gabled nave and transepts, an octagonal drum and dome over the crossing.
      const eave = 13.5;
      const drumTop = 24;
      const crossing = [42.6,103];
      const drum = { poly: campusOctagon(...crossing,7.4) };
      const drumCenter = polygonCentroid(drum.poly);
      faces = [
        ...extrudePrism(project,{...building,name:""},center,eave,className,landmark,brick),
        ...gableRoof(project,[22.4,95.1,59,111.1],eave,eave+5.6,true),
        ...gableRoof(project,[36.7,90.6,48.5,115.5],eave,eave+5.6,false),
        ...extrudePrism(project,drum,drumCenter,drumTop,className+" chapel-drum",landmark,brick,eave),
        ...drawDome(project,drumCenter,drum.poly,drumTop,building.height-drumTop-2,false,.97),
        ...extrudePrism(project,{poly:campusOctagon(...crossing,1.3)},drumCenter,building.height,className+" chapel-drum",landmark,false,building.height-2.6),
      ];
    } else if (building.id === BUTLER_LIBRARY_ID) {
      // Join the two nearly collinear segments behind the main colonnade.
      const lower = { ...building, poly: building.poly.filter((_, index) => index !== 2) };
      const baseHeight = height * .74;
      const upper = {
        name: building.name,
        levels: 2,
        poly: [[-74,-108],[-14,-108],[-14,-151],[-74,-151]]
          .map(([east,north]) => {
            const {lat,lon} = campusOffset(east,north);
            return [lat,lon];
          }),
      };
      // Flat roof: the main block's parapet, then a set-back attic storey with its own flat deck.
      faces = [
        ...extrudePrism(project,lower,center,baseHeight,className,landmark,false),
        insetRoof(project,lower.poly,baseHeight,"#cbc3b2",.96),
        ...extrudePrism(project,upper,center,height,className + " butler-upper",landmark,false,baseHeight),
        insetRoof(project,upper.poly,height,"#bdb6a7",.94),
      ];
    } else {
      const roof = HIPPED_ROOF_BUILDINGS.has(building.id) ? hippedRoof(project,building.poly,walls) : null;
      faces = roof ? [
        ...extrudePrism(project,building,center,walls-roof.rise,className,landmark,brick),
        ...roof.faces,
      ] : extrudePrism(project, building, center, walls, className, landmark, brick);
    }
    const nodePoint = project(center[0], center[1], height + 1);
    const name = building.name || "University building";
    const typeLabels = {university:"Academic building",college:"Academic building",school:"Academic building",dormitory:"Residence hall",apartments:"Residence",roof:"Pavilion"};
    const tag = LANDMARK_BY_NAME.get(name)?.subtitle
      || (/library/i.test(name) ? "Library" : typeLabels[building.type] || "Campus building");
    const node = `<circle class="campus-building-node ${landmark ? "landmark" : ""}" data-building-node="${escapeXml(name)}" data-building-tag="${escapeXml(tag)}" tabindex="0" aria-label="${escapeXml(name+", "+tag)}" cx="${nodePoint[0].toFixed(1)}" cy="${nodePoint[1].toFixed(1)}" r="${landmark ? 3 : 2.2}"/>`;
    return {name: building.name, faces, node, tag, selected};
  }

  function gatePosition(name, across = 0, depth = 0) {
    return campusOffset((name === "Broadway Gate" ? -166 : 78) + depth, across);
  }

  // Cross-sections are horizontal rings in local east/north coordinates.
  function monumentMesh(place, rings, palette) {
    const faces=[];
    const count=rings[0].length;
    const points=rings.map((ring)=>ring.map((p)=>place(...p)));
    const outline=points[0];
    const winding=outline.reduce((sum,a,index)=>{
      const b=outline[(index+1)%count];
      return sum+a[0]*b[1]-b[0]*a[1];
    },0);
    const face=(vertices,fill,top)=>surface(vertices,
      `<polygon points="${pointsAttr(vertices)}" fill="${fill}" stroke="${palette[3]}" stroke-width=".24" stroke-linejoin="round"/>`,top);
    for(let level=0;level<points.length-1;level+=1) {
      for(let index=0;index<count;index+=1) {
        const next=(index+1)%count;
        const a=points[level][index],b=points[level][next];
        const c=points[level+1][next],d=points[level+1][index];
        // Split each panel into triangles so leaned limbs retain exact depth planes.
        for(const vertices of [[a,b,c],[a,c,d]]) {
          const [p,q,r]=vertices;
          const area=(q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]);
          if(area*winding<=0 || Math.abs(area)<.0001) continue;
          faces.push(face(vertices,palette[Math.floor(index*2/count)]));
        }
      }
    }
    const cap=points.at(-1);
    faces.push(face(cap,palette[2],cap[0][2]));
    return faces;
  }

  // Sweep a rectangular section along a smooth path (local sculpture units, z up). Faces are
  // culled by their outward normals and shaded by how much they face the light.
  function sweptBeam(place, controls, width, thickness, palette, samples = 3) {
    const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
    const add=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k];
    const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
    const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
    const unit=(a)=>{const l=Math.hypot(...a)||1;return a.map((v)=>v/l);};
    const path=[];
    for(let index=0;index<controls.length-1;index+=1) {
      const p0=controls[Math.max(0,index-1)], p1=controls[index], p2=controls[index+1], p3=controls[Math.min(controls.length-1,index+2)];
      for(let step=0;step<samples;step+=1) {
        const t=step/samples, t2=t*t, t3=t2*t;
        path.push([0,1,2].map((axis)=>.5*((2*p1[axis])+(-p0[axis]+p2[axis])*t
          +(2*p0[axis]-5*p1[axis]+4*p2[axis]-p3[axis])*t2+(-p0[axis]+3*p1[axis]-3*p2[axis]+p3[axis])*t3)));
      }
    }
    path.push(controls.at(-1));
    const rings=path.map((point,index)=>{
      const tangent=unit(sub(path[Math.min(path.length-1,index+1)],path[Math.max(0,index-1)]));
      let side=cross(tangent,[0,0,1]);
      if(Math.hypot(...side)<.2) side=cross(tangent,[0,1,0]);
      side=unit(side);
      const normal=unit(cross(side,tangent));
      return [[1,1],[-1,1],[-1,-1],[1,-1]].map(([a,b])=>add(add(point,side,a*width/2),normal,b*thickness/2));
    });
    // Which screen winding faces the viewer: an upward square seen from above.
    const probe=[[0,0,0],[1,0,0],[1,1,0]].map((q)=>place(...q));
    const facing=Math.sign((probe[1][0]-probe[0][0])*(probe[2][1]-probe[0][1])-(probe[1][1]-probe[0][1])*(probe[2][0]-probe[0][0]));
    const light=unit([-.4,-.5,.8]);
    const faces=[];
    const emit=(vertices,outward)=>{
      let local=vertices;
      if(dot(cross(sub(local[1],local[0]),sub(local[2],local[0])),outward)<0) local=[...local].reverse();
      const normal=unit(cross(sub(local[1],local[0]),sub(local[2],local[0])));
      const shown=local.map((q)=>place(...q));
      for(let index=1;index<shown.length-1;index+=1) {
        const [a,b,c]=[shown[0],shown[index],shown[index+1]];
        const area=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
        if(Math.abs(area)<.0001 || Math.sign(area)!==facing) return;
      }
      const lit=dot(normal,light);
      const fill=lit>.55?palette[2]:lit>.1?palette[1]:palette[0];
      for(let index=1;index<shown.length-1;index+=1) {
        const tri=[shown[0],shown[index],shown[index+1]];
        faces.push(surface(tri,`<polygon points="${pointsAttr(tri)}" fill="${fill}" stroke="${fill}" stroke-width=".18" stroke-linejoin="round"/>`));
      }
    };
    for(let level=0;level<rings.length-1;level+=1) {
      const center=rings[level].reduce((sum,q)=>add(sum,q,.25),[0,0,0]);
      for(let edge=0;edge<4;edge+=1) {
        const next=(edge+1)%4;
        const quad=[rings[level][edge],rings[level][next],rings[level+1][next],rings[level+1][edge]];
        const mid=quad.reduce((sum,q)=>add(sum,q,.25),[0,0,0]);
        emit(quad,sub(mid,center));
      }
    }
    emit(rings[0],sub(path[0],path[1]));
    emit(rings.at(-1),sub(path.at(-1),path.at(-2)));
    return faces;
  }

  function monumentBox(place,x,y,width,depth,bottom,top,palette) {
    const ring=(z)=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>[x+a*width/2,y+b*depth/2,z]);
    return monumentMesh(place,[ring(bottom),ring(top)],palette);
  }

  const LOCATION_PIN_PATH = "M0 0C-3-4-11-12-11-19a11 11 0 0 1 22 0C11-12 3-4 0 0Z";

  function drawSubwayEntrance(project) {
    // Campus-side sidewalk, north of the Broadway Gate.
    const point=(east,north,z=0)=>{
      const {lat,lon}=campusOffset(-170+east,17+north);
      return project(lat,lon,z);
    };
    const footprint=[point(-1.25,-4),point(1.25,-4),point(1.25,4),point(-1.25,4)];
    const stairTreads=Array.from({length:10},(_,index)=>{
      const north=-3.7+index*.75;
      return `<polyline points="${pointsAttr([point(-1.12,north),point(1.12,north)])}"/>`;
    }).join("");
    const rails=[-1.3,1.3].map((east)=>{
      const ribs=[-3.9,-2,-.1,1.8,3.9].map((north)=>
        `<polyline points="${pointsAttr([point(east,north),point(east,north,1.12)])}"/>`
      ).join("");
      return ribs+`<polyline points="${pointsAttr([point(east,-4,1.12),point(east,4,1.12)])}"/>`;
    }).join("");
    const posts=[-1.34,1.34].map((east)=>{
      const top=point(east,-4,2);
      return `<polyline points="${pointsAttr([point(east,-4),top])}" stroke="#28463b" stroke-width="1"/>
        <circle cx="${top[0]}" cy="${top[1]}" r="1.18" fill="#a2bb85" stroke="#28463b" stroke-width=".4"/>`;
    }).join("");
    const [x,y]=point(0,-2);
    return `<g role="img" aria-label="116th Street–Columbia University subway entrance, line 1">
      <title>116 St–Columbia University · 1 subway entrance</title>
      <polygon points="${pointsAttr(footprint)}" fill="#515651" stroke="#29352e" stroke-width=".65"/>
      <g fill="none" stroke="#abae9f" stroke-width=".42">${stairTreads}</g>
      <g fill="none" stroke="#28463b" stroke-width=".88">${rails}</g>
      ${posts}
      <g class="campus-course-cursor" style="--course-pin-color:#242522" transform="translate(${x} ${y})">
        <path class="course-cursor-pin" d="${LOCATION_PIN_PATH}"/>
        <circle cy="-19" r="5.6" fill="#c93536"/>
        <text class="course-cursor-label" y="-19" text-anchor="middle" dominant-baseline="central">1</text>
        <rect class="course-cursor-label-bg" x="-27" y="-51" width="54" height="16" rx="4"/>
        <text class="course-cursor-label" y="-40" text-anchor="middle">Subway</text>
      </g>
    </g>`;
  }

  function drawGate(projectLevel, landmark, selectedName) {
    const broadway=landmark.name==="Broadway Gate";
    const anchor=gatePosition(landmark.name);
    const base=campusElevation(anchor.lat,anchor.lon);
    const place=(depth,across,z)=>{
      const {lat,lon}=gatePosition(landmark.name,across,depth);
      return [...projectLevel(lat,lon,base+z),base+z];
    };
    const stone=["#c5b9a5","#e0d5c0","#eee5d4","#756958"];
    const span=broadway?6.4:5.6;
    const wings=broadway?11.7:10.5;
    const faces=[];
    for(const [start,end,height] of [[-wings,-span,2.1],[-span,span,3.1],[span,wings,2.1]]) {
      const crown=(x)=>height+(height>3?.65*(1-(x/span)**2):0);
      const rail=(vertices)=>`<polyline points="${pointsAttr(vertices)}"/>`;
      const bars=Math.ceil((end-start)/.46);
      const pickets=Array.from({length:bars+1},(_,index)=>{
        const x=start+(end-start)*index/bars;
        return rail([place(0,x,.16),place(0,x,crown(x))]);
      });
      for(const z of [.5,1.05]) pickets.push(rail([place(0,start,z),place(0,end,z)]));
      pickets.push(rail(Array.from({length:9},(_,i)=>{
        const x=start+(end-start)*i/8;
        return place(0,x,crown(x)-.23);
      })));
      const plane=[place(0,start,0),place(0,end,0),place(0,end,height+.66),place(0,start,height+.66)];
      if(Math.abs(plane[0][0]-plane[1][0])>.001) {
        faces.push({...surface(plane,`<g fill="none" stroke="#343b36" stroke-width=".8">${pickets.join("")}</g>`),occludes:false});
      }
    }
    for(const [across,width,height] of [[-wings,.8,2.65],[wings,.8,2.65],[-span,1.65,broadway?5.4:4.75],[span,1.65,broadway?5.4:4.75]]) {
      faces.push(...monumentBox(place,0,across,width+.16,width+.16,0,.38,stone));
      faces.push(...monumentBox(place,0,across,width,width,.38,height-.29,stone));
      faces.push(...monumentBox(place,0,across,width+.29,width+.29,height-.29,height,stone));
    }
    return {landmark:landmark.name,selected:landmark.name===selectedName,faces};
  }

  function drawAlmaMater(projectLevel, landmark, selectedName) {
    const elevation=campusElevation(landmark.lat,landmark.lng);
    const scale=1.25;
    const place=(east,north,z)=>{
      const [lat,lng]=offsetGeo(landmark.lat,landmark.lng,scale*(.875*east+.484*north),scale*(-.484*east+.875*north));
      return [...projectLevel(lat,lng,elevation+z*scale),elevation+z*scale];
    };
    const stone=["#b6ad9e","#d1c8b7","#e4ddce","#827b6e"];
    const marble=["#555252","#77716d","#8c837d","#484541"];
    const bronze=["#424b44","#657068","#768074","#353e38"];
    const lit=["#545c51","#70786a","#8a8c78","#42483e"];
    const faces=[];
    const box=(x,y,w,d,b,t,palette)=>faces.push(...monumentBox(place,x,y,w,d,b,t,palette));
    const form=(sections,palette=bronze)=>{
      const rings=sections.map(([x,y,z,rx,ry])=>Array.from({length:8},(_,i)=>{
        const angle=i*Math.PI/4;
        return [x+rx*Math.cos(angle),y+ry*Math.sin(angle),z];
      }));
      faces.push(...monumentMesh(place,rings,palette));
    };
    box(0,0,2.65,1.92,0,.20,stone);
    box(0,0,2.20,1.58,.20,1.20,stone);
    box(0,0,2.34,1.70,1.20,1.46,marble);
    box(0,.08,1.32,.94,1.46,1.88,bronze);
    box(0,.46,1.25,.19,1.86,2.78,bronze);
    for(const x of [-.66,.66]) box(x,.01,.14,.91,1.82,2.47,lit);
    // Robe pools at the feet, bends over the knees, then tapers at the waist.
    form([[0,-.29,1.47,.51,.40],[0,-.36,1.83,.57,.49],[0,-.30,2.11,.56,.48],[0,.02,2.40,.38,.33]]);
    form([[0,.02,2.32,.34,.29],[0,.06,2.64,.36,.28],[0,.08,2.92,.48,.27],[0,.08,3.06,.28,.21]]);
    form([[0,.08,3.02,.15,.15],[0,.06,3.24,.16,.16],[0,.04,3.43,.24,.22],[0,.08,3.64,.20,.20],[0,.10,3.73,.11,.12]],lit);
    form([[-.77,-.09,2.53,.12,.14],[-.59,-.01,2.73,.14,.15],[-.40,.07,2.98,.17,.18]]);
    form([[-.76,-.09,2.56,.13,.14],[-.91,-.13,2.88,.10,.10],[-1.01,-.14,3.18,.10,.09]],lit);
    form([[.76,-.04,2.51,.13,.14],[.56,.02,2.77,.16,.16],[.38,.08,2.98,.17,.18]]);
    form([[.75,-.04,2.57,.12,.13],[.94,-.10,2.79,.10,.10],[1.10,-.14,2.94,.115,.09]],lit);
    form([[-1.01,-.14,2.90,.047,.047],[-1.01,-.14,4.07,.045,.045]],lit);
    form([[-1.01,-.14,4.07,.083,.083],[-1.01,-.14,4.18,.047,.047]],lit);
    box(.08,-.44,.66,.42,2.06,2.13,lit);
    return {landmark:landmark.name,selected:landmark.name===selectedName,faces};
  }

  /*
   * Outdoor sculptures, placed in campus-grid meters (east along College Walk, north toward
   * 120th). Revson Plaza is the deck over Amsterdam Avenue, about 6 m above the street.
   * Each is a simple original glyph of its massing, not a likeness of the artwork.
   */
  const REVSON_PLAZA = { west: 80, east: 122, south: 30, north: 82, level: 6 };
  const SCULPTURES = [
    { name: "The Thinker", tag: "Rodin · Philosophy Hall", kind: "thinker", at: [49,63] },
    { name: "The Great God Pan", tag: "George Grey Barnard · Lewisohn lawn", kind: "pan", at: [-128,62] },
    { name: "Curl", tag: "Clement Meadmore · Uris Hall", kind: "curl", at: [-42,165] },
    { name: "Scholars' Lion", tag: "Greg Wyatt · Dodge Fitness Center", kind: "lion", at: [-13,237] },
    { name: "Le Marteleur", tag: "Constantin Meunier · Engineering", kind: "marteleur", at: [30,305] },
    { name: "Three-Way Piece: Points", tag: "Henry Moore · Revson Plaza", kind: "threeway", at: [104,74], z: REVSON_PLAZA.level },
    { name: "Tightrope Walker", tag: "Kees Verkade · Revson Plaza", kind: "tightrope", at: [114,78], z: REVSON_PLAZA.level },
    { name: "Bellerophon Taming Pegasus", tag: "Jacques Lipchitz · Jerome Greene Hall", kind: "bellerophon", at: [117,38], z: REVSON_PLAZA.level },
    { name: "Thomas Jefferson", tag: "William Ordway Partridge · Pulitzer Hall", kind: "standing", at: [-94,-25] },
    { name: "Alexander Hamilton", tag: "William Ordway Partridge · Hamilton Hall", kind: "standing", at: [6,-28] },
  ];

  function revsonPlaza(projectLevel) {
    const {west,east,south,north,level} = REVSON_PLAZA;
    const place = (x,y,z) => {
      const {lat,lon} = campusOffset(x,y);
      return [...projectLevel(lat,lon,z),z];
    };
    const deck = ["#c9bea9","#ddd3c0","#e7dfcf","#8f8472"];
    return {faces: [
      ...monumentBox(place,(west+east)/2,(south+north)/2,east-west,north-south,level-.9,level,deck),
      ...[[west+4,south+6],[west+4,north-6],[east-14,south+6],[east-14,north-6]].flatMap(([x,y]) =>
        monumentBox(place,x,y,1.6,1.6,0,level-.9,deck)),
    ]};
  }

  function drawSculpture(projectLevel, item, selectedName) {
    const [east,north] = item.at;
    const origin = campusOffset(east,north);
    const ground = item.z ?? campusElevation(origin.lat,origin.lon);
    // Drawn at roughly twice life size so a 3 m bronze still reads at map scale.
    const scale = 2.6;
    const place = (x,y,z) => {
      const {lat,lon} = campusOffset(east + x*scale, north + y*scale);
      return [...projectLevel(lat,lon,ground + z*scale),ground + z*scale];
    };
    const stone = ["#b6ad9e","#d1c8b7","#e4ddce","#827b6e"];
    const bronze = ["#424b44","#657068","#768074","#353e38"];
    const steel = ["#2f302e","#454642","#5a5b56","#1f201e"];
    const faces = [];
    const box = (x,y,w,d,b,t,palette=bronze) => faces.push(...monumentBox(place,x,y,w,d,b,t,palette));
    const form = (sections,palette=bronze) => {
      const rings = sections.map(([x,y,z,rx,ry]) => Array.from({length:8},(_,i) => {
        const angle = i*Math.PI/4;
        return [x + rx*Math.cos(angle), y + ry*Math.sin(angle), z];
      }));
      faces.push(...monumentMesh(place,rings,palette));
    };
    const standingFigure = (base, height = 1.9) => {
      form([[0,0,base,.32,.24],[0,0,base+height*.5,.26,.2],[0,0,base+height*.78,.3,.22],[0,0,base+height*.86,.12,.12]]);
      form([[0,0,base+height*.86,.13,.13],[0,0,base+height,.12,.12]]);
    };
    switch (item.kind) {
      case "thinker":
        box(0,0,1.5,1.2,0,1.7,stone);
        box(0,.1,.9,.7,1.7,2.15);
        form([[0,.15,2.15,.34,.3],[.05,-.05,2.6,.3,.26],[.12,-.22,2.95,.26,.22]]);
        form([[.15,-.3,2.95,.13,.13],[.18,-.36,3.18,.13,.13]]);
        box(.18,-.38,.18,.5,2.25,2.85);
        break;
      case "pan":
        box(0,0,3,1.6,0,.55,stone);
        box(-.2,0,2.2,.9,.55,.95);
        form([[.95,0,.9,.22,.22],[1.05,0,1.25,.18,.18]]);
        box(-1.2,0,.35,.6,.95,1.35);
        break;
      case "curl":
        // A square-section black steel beam: a cut end tipped up on the left, a rising wave that
        // rolls over at the crest, a trough near the grass, and a second cut end lifting on the right.
        box(0,0,4.6,1.5,0,.05,["#6f8a5f","#86a172","#97b083","#55704a"]);
        faces.push(...sweptBeam(place,[
          [-2.05,-.28,.95],[-1.75,-.25,.42],[-1.25,-.2,.3],[-.75,-.14,.62],[-.38,-.06,1.12],
          [-.02,.02,1.32],[.3,.08,1.12],[.42,.12,.7],[.62,.16,.34],[1.05,.2,.27],[1.55,.24,.42],[2.0,.27,.8],
        ],.44,.5,steel));
        break;
      case "lion":
        box(0,0,2.2,1.1,0,1.1,stone);
        box(0,0,1.6,.7,1.1,1.75);
        box(.85,0,.55,.6,1.45,2.25);
        box(-.85,0,.2,.2,1.5,1.9);
        break;
      case "marteleur":
        box(0,0,1.2,1.2,0,1.3,stone);
        standingFigure(1.3, 1.95);
        box(.38,-.05,.12,.12,2.3,3.15);
        box(.38,-.05,.34,.2,3.05,3.25);
        break;
      case "threeway":
        box(0,0,1.6,1.6,0,.5,stone);
        form([[0,0,.5,.7,.6],[0,0,1.3,.95,.8],[0,0,2.0,.5,.45],[0,0,2.2,.12,.12]]);
        form([[.55,.35,1.2,.25,.25],[1.15,.6,1.5,.05,.05]]);
        form([[-.55,.35,1.2,.25,.25],[-1.15,.65,1.6,.05,.05]]);
        break;
      case "tightrope":
        box(0,0,1,1,0,.45,stone);
        box(0,0,.14,.14,.45,4.2,steel);
        standingFigure(4.2, 1.1);
        box(0,0,1.8,.06,4.85,4.92,steel);
        break;
      case "bellerophon":
        box(0,0,3.4,2.2,0,1.2,stone);
        form([[0,0,1.2,1.1,.7],[.2,0,2.6,1.3,.75],[.5,0,3.6,1.0,.6],[.9,0,4.4,.5,.35]]);
        box(1.35,0,.6,.5,4.2,5.3);
        box(-.6,.6,1.6,.12,3.3,5.6);
        box(-.6,-.6,1.6,.12,3.3,5.6);
        standingFigure(3.6, 2.6);
        break;
      default:
        box(0,0,1.2,1.2,0,1.6,stone);
        standingFigure(1.6, 2.1);
    }
    return { faces, hit: { name: item.name, tag: item.tag }, selected: item.name === selectedName };
  }

  // The day's classes in order, joined by the shortest walks over the path network.
  function drawWalkingRoute(project, centralBuildings, lines, visible = () => true) {
    const stops = (MODEL_STATE.route || []).map((target) => {
      const alias = normalizeBuildingName(target.name);
      let match = centralBuildings.find((entry) => {
        const candidate = normalizeBuildingName(entry.building.name);
        return candidate === alias || candidate.includes(alias) || alias.includes(candidate);
      });
      if (!match) {
        let distance = Infinity;
        for (const entry of centralBuildings) {
          const current = geoDistanceMeters(target.lat, target.lng, entry.center[0], entry.center[1]);
          if (current < distance) { distance = current; match = entry; }
        }
        if (distance > 90) match = null;
      }
      return {
        ...target,
        point: campusMeters(match?.center[0] ?? target.lat, match?.center[1] ?? target.lng),
        ring: match ? match.building.poly.map(([lat,lon]) => campusMeters(lat,lon)) : null,
      };
    });
    const result = { legs: [], meters: 0, minutes: 0 };
    if (stops.length < 2) {
      window.CAMPUS_ROUTE_RESULT = result;
      window.dispatchEvent(new CustomEvent("campus-route", { detail: result }));
      return { under: "", over: "" };
    }
    const graph = buildWalkGraph(lines);
    const toScreen = ([east,north]) => {
      const {lat,lon} = campusOffset(east,north);
      return project(lat,lon,.3);
    };
    const entries = stops.map((stop) => walkEntries(graph, stop, visible));
    const paths = [];
    const ghostLinks = [];
    const doors = stops.map(() => null);
    for (let index = 1; index < stops.length; index += 1) {
      const from = stops[index-1], to = stops[index];
      const walk = shortestWalk(graph, entries[index-1], entries[index]);
      let meters = Math.hypot(to.point[0]-from.point[0], to.point[1]-from.point[1]) * 1.3;
      if (walk) {
        meters = walk.cost;
        paths.push(walk.points);
        doors[index-1] = doors[index-1] || walk.points[0];
        doors[index] = walk.points.at(-1);
        // Off-map stops: carry on as a dashed bearing line past the last drawn street.
        for (const [stop,end] of [[from,walk.points[0]],[to,walk.points.at(-1)]]) {
          if (!stop.offMap) continue;
          const dx = stop.point[0]-end[0], dy = stop.point[1]-end[1], length = Math.hypot(dx,dy) || 1;
          ghostLinks.push({ from: end, to: [end[0]+dx/length*35, end[1]+dy/length*35], name: stop.name });
        }
      }
      result.legs.push({
        from: from.label || from.name, to: to.label || to.name,
        fromBuilding: from.name, toBuilding: to.name,
        meters: Math.round(meters / 10) * 10,
        minutes: Math.max(1, Math.round(meters / WALK_SPEED)),
        offMap: Boolean(from.offMap || to.offMap),
        sameBuilding: from.name === to.name,
      });
      result.meters += meters;
    }
    result.meters = Math.round(result.meters / 10) * 10;
    result.minutes = result.legs.reduce((sum, leg) => sum + leg.minutes, 0);
    window.CAMPUS_ROUTE_RESULT = result;
    window.dispatchEvent(new CustomEvent("campus-route", { detail: result }));

    const line = (points) => points.map(toScreen).map(([x,y],index) => `${index ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join("");
    const under = `<g class="campus-route" fill="none" stroke-linecap="round" stroke-linejoin="round">
      ${paths.map((points) => `<path d="${line(points)}" stroke="#fffaf2" stroke-width="5.6"/>`).join("")}
      ${paths.map((points) => `<path d="${line(points)}" stroke="#b5304f" stroke-width="3"/>`).join("")}
    </g>`;
    const markers = doors.map((door, index) => {
      if (!door) return "";
      const [x,y] = toScreen(door);
      return `<g class="campus-route-stop" transform="translate(${x.toFixed(1)} ${y.toFixed(1)})">
        <circle r="6.4" fill="#b5304f" stroke="#fffaf2" stroke-width="1.6"/>
        <text y="2.6" text-anchor="middle" font-size="7.4" font-weight="700" fill="#fff">${index + 1}</text></g>`;
    }).join("");
    const bearings = ghostLinks.map(({from,to,name}) => {
      const [x1,y1] = toScreen(from), [x2,y2] = toScreen(to);
      const angle = Math.atan2(y2-y1, x2-x1) * 180 / Math.PI;
      return `<path d="M${x1.toFixed(1)} ${y1.toFixed(1)}L${x2.toFixed(1)} ${y2.toFixed(1)}" stroke="#b5304f" stroke-width="2" stroke-dasharray="3 3" fill="none"/>
        <g transform="translate(${x2.toFixed(1)} ${y2.toFixed(1)}) rotate(${angle.toFixed(1)})"><path d="M0 0L-6 -3.6L-6 3.6Z" fill="#b5304f"/></g>
        <text x="${x2.toFixed(1)}" y="${(y2-7).toFixed(1)}" text-anchor="middle" font-size="7" font-weight="700" fill="#7a1f35" stroke="#fffaf2" stroke-width="2.4" paint-order="stroke">to ${escapeXml(name)}</text>`;
    }).join("");
    // Over the buildings: a faint trace so the route still reads where a building hides it.
    const over = `<g fill="none" stroke="#b5304f" stroke-width="1.3" stroke-dasharray="1.5 2.5" opacity=".55" stroke-linecap="round">
      ${paths.map((points) => `<path d="${line(points)}"/>`).join("")}</g>${bearings}${markers}`;
    return { under, over };
  }

  function drawCoursePointers(project, centralBuildings) {
    const targets = window.CAMPUS_MODEL_COURSE_TARGETS || [];
    const resolved = targets.map((target, index) => {
      const alias = normalizeBuildingName(target.name);
      let match = centralBuildings.find((entry) => {
        const candidate = normalizeBuildingName(entry.building.name);
        return candidate === alias || candidate.includes(alias) || alias.includes(candidate);
      });
      if (!match) {
        let distance = Infinity;
        for (const entry of centralBuildings) {
          const current = geoDistanceMeters(target.lat, target.lng, entry.center[0], entry.center[1]);
          if (current < distance) {
            distance = current;
            match = entry;
          }
        }
        if (distance > 90) match = null;
      }
      const offCampus = !match;
      const lat = match?.center[0] ?? clamp(target.lat, BOUNDS.south + 0.0001, BOUNDS.north - 0.0001);
      const lng = match?.center[1] ?? clamp(target.lng, BOUNDS.west + 0.0001, BOUNDS.east - 0.0001);
      const height = offCampus ? 8 : (Number(match?.building.height) || 20);
      const top = project(lat, lng, height + 1);
      const labels = [...new Set((target.codes || []).map((code) => String(code).trim()).filter(Boolean))];
      if (!labels.length) labels.push("Selected course");
      const width = Math.max(54, ...labels.map((label) => label.length * 6.4 + 14));
      const labelHeight = labels.length * 13 + 4;
      return { target, index, offCampus, top, labels, width, labelHeight };
    });

    const pinRects = resolved.map(({ top }) => ({ left: top[0] - 12, right: top[0] + 12, top: top[1] - 31, bottom: top[1] + 2 }));
    const placedRects = [];
    const overlaps = (a, b, gap = 5) =>
      a.left < b.right + gap && a.right + gap > b.left && a.top < b.bottom + gap && a.bottom + gap > b.top;
    const placeLabel = (item) => {
      const [anchorX, anchorY] = item.top;
      const { width, labelHeight } = item;
      const candidates = [];
      const add = (centerX, top, cost) => candidates.push({
        left: centerX - width / 2,
        right: centerX + width / 2,
        top,
        bottom: top + labelHeight,
        centerX,
        cost,
      });
      const above = anchorY - 35 - labelHeight;
      add(anchorX, above, 0);
      const sideOffset = width / 2 + 22;
      add(anchorX - sideOffset, anchorY - labelHeight / 2 - 18, 22);
      add(anchorX + sideOffset, anchorY - labelHeight / 2 - 18, 22);
      add(anchorX - sideOffset, above, 30);
      add(anchorX + sideOffset, above, 30);
      for (let level = 1; level <= 10; level += 1) {
        const raise = level * (labelHeight + 8);
        add(anchorX, above - raise, raise);
        add(anchorX - sideOffset, above - raise, raise + 30);
        add(anchorX + sideOffset, above - raise, raise + 30);
      }
      const below = anchorY + 15;
      add(anchorX, below, labelHeight + 42);
      add(anchorX - sideOffset, below, labelHeight + 62);
      add(anchorX + sideOffset, below, labelHeight + 62);

      const isClear = (candidate) => candidate.left >= 4 && candidate.right <= VIEW.width - 4
        && candidate.top >= 4 && candidate.bottom <= VIEW.height - 4
        && !pinRects.some((rect) => overlaps(candidate, rect))
        && !placedRects.some((rect) => overlaps(candidate, rect));
      let chosen = candidates.find(isClear);

      // Very dense schedules get a nearby open grid position rather than hiding a label.
      if (!chosen) {
        const grid = [];
        for (let row = 0; row <= VIEW.height - labelHeight - 8; row += labelHeight + 10) {
          for (let column = 4; column <= VIEW.width - width - 4; column += width + 10) {
            const centerX = column + width / 2;
            grid.push({
              left: column,
              right: column + width,
              top: row + 4,
              bottom: row + 4 + labelHeight,
              centerX,
              cost: Math.hypot(centerX - anchorX, row + 4 - above),
            });
          }
        }
        grid.sort((a, b) => a.cost - b.cost);
        chosen = grid.find(isClear) || candidates[candidates.length - 1];
      }
      placedRects.push(chosen);
      return chosen;
    };

    for (const item of [...resolved].sort((a, b) => b.labelHeight - a.labelHeight || a.index - b.index)) {
      item.labelRect = placeLabel(item);
    }

    return resolved.map(({ target, index, offCampus, top, labels, width, labelHeight, labelRect }) => {
      const [anchorX, anchorY] = top;
      const labelTop = labelRect.top - anchorY;
      const labelLeft = labelRect.left - anchorX;
      const labelCenter = labelRect.centerX - anchorX;
      const labelRows = labels.map((label, labelIndex) =>
        `<text class="course-cursor-label" x="${labelCenter}" y="${labelTop + 10 + labelIndex * 13}" text-anchor="middle">${escapeXml(label)}</text>`
      ).join("");
      const labelIsAbove = labelRect.bottom <= anchorY - 31;
      const labelIsLeft = labelRect.right <= anchorX - 12;
      const labelIsRight = labelRect.left >= anchorX + 12;
      const leader = labelIsAbove && Math.abs(labelCenter) < 1
        ? ""
        : labelIsAbove
          ? `<path class="course-cursor-leader" d="M0 -31 L${labelCenter} ${labelTop + labelHeight + 2}"/>`
          : labelIsLeft
            ? `<path class="course-cursor-leader" d="M-11 -19 L${labelRect.right - anchorX - 2} ${labelTop + labelHeight / 2}"/>`
            : labelIsRight
              ? `<path class="course-cursor-leader" d="M11 -19 L${labelLeft + 2} ${labelTop + labelHeight / 2}"/>`
              : "";
      return `<g class="campus-course-cursor ${offCampus ? "off-campus" : ""}" transform="translate(${top[0]} ${top[1]})" data-course-cursor="${index}">
        <title>${escapeXml(labels.join(" · "))} · ${escapeXml(target.name)}</title>
        ${leader}
        <path class="course-cursor-pin" d="${LOCATION_PIN_PATH}"/>
        <circle cx="0" cy="-19" r="3.7" fill="#fff"/>
        <rect class="course-cursor-label-bg" x="${labelLeft}" y="${labelTop}" width="${width}" height="${labelHeight}" rx="4"/>
        ${labelRows}
        ${offCampus ? `<text class="course-cursor-destination" y="14" text-anchor="middle">↑ ${escapeXml(target.name)}</text>` : ""}
      </g>`;

    }).join("");
  }

  function lowLibraryTerrace(project) {
    const solid = (west,east,south,north,bottom,top,capColor="#ddd3c2") => {
      const outline = [[west,south],[east,south],[east,north],[west,north]];
      const vertex = ([x,y],z) => {
        const {lat,lon}=campusOffset(x,y);
        return [...project(lat,lon,z),z];
      };
      const base = outline.map((p)=>vertex(p,bottom));
      const cap = outline.map((p)=>vertex(p,top));
      const signedArea = base.reduce((area,a,i)=>{
        const b=base[(i+1)%base.length];
        return area+a[0]*b[1]-b[0]*a[1];
      },0);
      const faces = [surface(cap,`<polygon points="${pointsAttr(cap)}" fill="${capColor}" stroke="#9c907e" stroke-width=".66"/>`,top)];
      for (const [i,a] of base.entries()) {
        const j=(i+1)%base.length;
        const b=base[j];
        if ((b[0]-a[0])*signedArea>=0) continue;
        const corners=[a,b,cap[j],cap[i]];
        const [from,to]=[outline[i],outline[j]];
        const at=(t,z)=>vertex([from[0]+(to[0]-from[0])*t,from[1]+(to[1]-from[1])*t],z);
        const joints=[];
        const columns=Math.max(1,Math.round(Math.hypot(to[0]-from[0],to[1]-from[1])/3.3));
        const rows=Math.ceil((top-bottom)/1.1);
        for(let row=0;row<rows;row+=1) {
          const z1=bottom+(top-bottom)*row/rows;
          const z2=bottom+(top-bottom)*(row+1)/rows;
          joints.push([at(0,z2),at(1,z2)]);
          for(let col=1;col<columns;col+=1) {
            const t=(col-(row%2)*.5)/columns;
            joints.push([at(t,z1),at(t,z2)]);
          }
        }
        const face = `<polygon points="${pointsAttr(corners)}" fill="${i%2 ? "#bfb09c" : "#b0a08c"}" stroke="#8c7d6a" stroke-width=".65"/>
          <g fill="none" stroke="#8e806c" stroke-width=".42" opacity=".64">${joints.map((line)=>`<polyline points="${pointsAttr(line)}"/>`).join("")}</g>
          <polygon points="${pointsAttr([at(0,top-.38),at(1,top-.38),at(1,top),at(0,top)])}" fill="#cec0ac"/>`;
        faces.push(surface(corners,face));
      }
      return faces;
    };
    const garden = (west,east) => {
      const south=25, north=49, floor=3.43, upper=5.8;
      const stairWest=(west+east)/2-2.6;
      const stairEast=stairWest+5.2;
      const beds=[...solid(west,east,south,north,3.39,floor,"#839674")];
      for(const y of [32.5,39.5]) beds.push(...solid(west+.6,east-.6,y,y+1.05,floor,floor+.035,"#e0d2b8"));
      const axis=(west+east)/2;
      beds.push(...solid(axis-.52,axis+.52,south,north,floor,floor+.036,"#e0d2b8"));
      beds.push(...solid(west-.7,east+.7,51.4,55.3,3.4,upper,"#b08773"));
      beds.push(...solid(west-.72,west+.24,25,51.4,3.4,upper));
      beds.push(...solid(east-.24,east+.72,25,51.4,3.4,upper));
      beds.push(...solid(west,stairWest,49,51.4,3.4,upper));
      beds.push(...solid(stairEast,east,49,51.4,3.4,upper));
      for(let i=0;i<12;i+=1) {
        const a=45+i*6.4/12;
        const b=45+(i+1)*6.4/12;
        const level=3.44+(upper-3.44)*(i+1)/12;
        beds.push(...solid(stairWest,stairEast,a,b,3.44,level,"#e5dbc9"));
      }
      for(const x of [west,east]) beds.push(...solid(x-.62,x+.62,south-.55,south+.65,3.4,upper+.24,"#e6dbc7"));
      return beds;
    };
    return [
      ...garden(-85,-66),
      ...garden(-22,-3),
      ...solid(-78,-62,56,74,3.4,7.6),
      ...solid(-25,-10,56,74,3.4,7.6),
      ...solid(-62,-25,72,74,6.9,7.6),
      ...solid(-87,-84,12,22,0,3.4),
      ...solid(-4,-1,12,22,0,3.4),
    ];
  }


  function campusTrees(project, buildings) {
    const positions = [
      ...[-153,-136,-119,-102,-84,-67,-20,-3,15,33,51,66].map((east)=>[east,9]),
      ...[-153,-137,-121,-104,-89,-69,-19,-2,16,34,51,65].map((east)=>[east,-9]),
      [-72,48],[-78,57],[-73,67],[-16,50],[-12,60],[-11,72],
      [-97,76],[-108,59],[-94,117],[-82,130],[-2,125],[4,107],
      [-94,-44],[-93,-67],[-91,-87],[2,-47],[3,-71],[4,-91],
    ];
    return positions.flatMap(([east,north],index)=>{
      const {lat,lon}=campusOffset(east,north);
      if(buildings.some(({building})=>pointInPolygon(lat,lon,building.poly))) return [];
      const radius=2.4+(index*7%6)*.24;
      const height=6+(index*13%5)*.52;
      const point=(fraction,angle,z)=>{
        const p=campusOffset(east+fraction*radius*Math.cos(angle),north+fraction*radius*Math.sin(angle));
        return [...project(p.lat,p.lon,z),z+campusElevation(p.lat,p.lon)];
      };
      const ring=Array.from({length:8},(_,i)=>point(.92+(i*11+index)%4*.06,i*Math.PI/4,height*.68));
      const top=point(.15,index,height);
      const palette=["#788b66","#87986c","#6a815d","#9ba879"];
      const faces=ring.map((p,i)=>{
        const vertices=[p,ring[(i+1)%ring.length],top];
        return surface(vertices,`<polygon points="${pointsAttr(vertices)}" fill="${palette[(i+index)%4]}" stroke="#6e825f" stroke-width=".24"/>`);
      });
      const shadow=ring.map((_,i)=>point(.9,i*Math.PI/4,0));
      const [baseX,baseY]=project(lat,lon);
      const [trunkX,trunkY]=project(lat,lon,height*.68);
      const trunk=`<polygon points="${pointsAttr(shadow)}" fill="#697957" opacity=".16"/>
        <path d="M${baseX} ${baseY}L${trunkX} ${trunkY}" stroke="#796c52" stroke-width=".72"/>`;
      return [{faces,trunk}];
    });
  }

  function drawRoadLabels(projectLevel, roadWays, centralBuildings) {
    if (!MODEL_STATE.labels || !MODEL_STATE.roads) return "";
    const names = [["Broadway", "Broadway"], ["Amsterdam Avenue", "Amsterdam Ave"], ["College Walk", "College Walk"]];
    const buildingRects = centralBuildings.flatMap(({ building, center }) => {
      if (!building.poly?.length) return [];
      const base = campusElevation(...center);
      const vertices = building.poly.flatMap(([lat, lng]) => [
        projectLevel(lat, lng, base),
        projectLevel(lat, lng, base + (Number(building.height) || 16)),
      ]);
      const xs = vertices.map(([x]) => x);
      const ys = vertices.map(([, y]) => y);
      return [{ left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) }];
    });
    const labelRects = [];
    const gap = 8;
    const clear = (rect) => rect.left >= 8 && rect.right <= VIEW.width - 8
      && rect.top >= 8 && rect.bottom <= VIEW.height - 8
      && !buildingRects.some((building) => rect.left < building.right + gap && rect.right + gap > building.left
        && rect.top < building.bottom + gap && rect.bottom + gap > building.top)
      && !labelRects.some((other) => rect.left < other.right + gap && rect.right + gap > other.left
        && rect.top < other.bottom + gap && rect.bottom + gap > other.top);
    const labels = names.flatMap(([name, label]) => {
      const runs = roadWays.filter((way) => way.tags.name === name)
        .flatMap((way) => clipGeometryRuns(way.geometry));
      runs.sort((a, b) => geometryLengthMeters(b) - geometryLengthMeters(a));
      const longest = runs[0];
      if (!longest) return [];
      const index = Math.floor((longest.length - 1) / 2);
      const a = longest[index];
      const b = longest[index + 1];
      const anchor = projectLevel((a.lat + b.lat) / 2, (a.lon + b.lon) / 2, 1);
      const width = Math.max(84, label.length * 7.2 + 32);
      return [{ name, label, anchorX: anchor[0], anchorY: anchor[1] - 7, width, height: 24 }];
    }).sort((a, b) => b.width - a.width);

    for (const item of labels) {
      let chosen = null;
      const directions = [0, -Math.PI / 2, Math.PI / 2, Math.PI, -Math.PI / 4, Math.PI / 4,
        -3 * Math.PI / 4, 3 * Math.PI / 4, -Math.PI / 6, Math.PI / 6, -5 * Math.PI / 6, 5 * Math.PI / 6];
      for (let radius = 0; radius <= 480 && !chosen; radius += radius === 0 ? 20 : 16) {
        const steps = radius === 0 ? [0] : directions;
        for (const direction of steps) {
          const centerX = item.anchorX + Math.cos(direction) * radius;
          const centerY = item.anchorY + Math.sin(direction) * radius;
          const rect = {
            left: centerX - item.width / 2,
            right: centerX + item.width / 2,
            top: centerY - item.height / 2,
            bottom: centerY + item.height / 2,
            centerX,
            centerY,
          };
          if (clear(rect)) { chosen = rect; break; }
        }
      }
      if (!chosen) {
        const candidates = [];
        for (let top = 8; top <= VIEW.height - item.height - 8; top += 18) {
          for (let left = 8; left <= VIEW.width - item.width - 8; left += 18) {
            const rect = { left, right: left + item.width, top, bottom: top + item.height,
              centerX: left + item.width / 2, centerY: top + item.height / 2 };
            if (clear(rect)) candidates.push(rect);
          }
        }
        candidates.sort((a, b) => Math.hypot(a.centerX - item.anchorX, a.centerY - item.anchorY)
          - Math.hypot(b.centerX - item.anchorX, b.centerY - item.anchorY));
        chosen = candidates[0] || { left: item.anchorX - item.width / 2, right: item.anchorX + item.width / 2,
          top: item.anchorY - item.height / 2, bottom: item.anchorY + item.height / 2,
          centerX: item.anchorX, centerY: item.anchorY };
      }
      item.rect = chosen;
      labelRects.push(chosen);
    }

    return labels.map(({ label, anchorX, anchorY, width, height, rect }) => {
      const edgeX = clamp(anchorX, rect.left, rect.right);
      const edgeY = clamp(anchorY, rect.top, rect.bottom);
      const leader = Math.hypot(anchorX - edgeX, anchorY - edgeY) > 10
        ? `<path class="campus-road-label-leader-halo" d="M${anchorX} ${anchorY}L${edgeX} ${edgeY}"/><path class="campus-road-label-leader" d="M${anchorX} ${anchorY}L${edgeX} ${edgeY}"/>`
        : "";
      return `${leader}<g class="campus-road-label" transform="translate(${rect.left} ${rect.top})">
        <rect class="campus-road-label-bg" width="${width}" height="${height}" rx="6"/>
        <path class="campus-road-label-pin" d="${LOCATION_PIN_PATH}" transform="translate(10 18) scale(.46)"/>
        <circle class="campus-road-label-pin-center" cx="10" cy="9.25" r="1.65"/>
        <text class="campus-road-label-text" x="20" y="15.5">${escapeXml(label)}</text>
      </g>`;
    }).join("");
  }

  function renderCampusModel(selectedName = MODEL_STATE.selected) {
    const host = document.querySelector("#campus-model-svg");
    const loading = document.querySelector("#map-loading");
    if (!host) return;
    const buildings = window.CAMPUS_3D?.buildings || [];
    const osm = window.CAMPUS_OSM?.elements || [];
    if (!buildings.length || !osm.length) {
      if (loading) loading.textContent = "Campus geometry is unavailable.";
      return;
    }
    MODEL_STATE.selected = selectedName || "";
    MODEL_STATE.built = true;
    const projectLevel = makeProjection(MODEL_STATE.rotation, MODEL_STATE.pitch);
    const project = (lat,lng,z=0)=>projectLevel(lat,lng,z+campusElevation(lat,lng));
    const mainCampus = CAMPUS_RECT.map(([east,north]) => campusOffset(east,north));
    const isMainCampus = (lat,lon) => pointInPolygon(lat,lon,mainCampus);
    // The part of the drawing the fixed camera shows, in projected units, with a margin.
    const viewMargin = 70;
    const toModel = (screen, center, pan) => (screen - center - pan) / MODEL_STATE.zoom + center;
    const viewWindow = {
      left: toModel(0, VIEW.centerX, MODEL_STATE.panX) - viewMargin,
      right: toModel(VIEW.width, VIEW.centerX, MODEL_STATE.panX) + viewMargin,
      top: toModel(0, VIEW.centerY, MODEL_STATE.panY) - viewMargin,
      bottom: toModel(VIEW.height, VIEW.centerY, MODEL_STATE.panY) + viewMargin,
    };
    const inView = (lat,lon) => {
      const [x,y] = projectLevel(lat,lon);
      return x > viewWindow.left && x < viewWindow.right && y > viewWindow.top && y < viewWindow.bottom;
    };
    const greenWays = osm.filter((item) => item.type === "way"
      && item.geometry?.length > 3
      && (item.tags?.landuse === "grass"
        || item.tags?.landuse === "recreation_ground"
        || item.tags?.landuse === "village_green"
        || item.tags?.leisure === "park"
        || item.tags?.leisure === "garden"
        || item.tags?.leisure === "pitch"
        || item.tags?.natural === "grass"
        || item.tags?.surface === "grass"));
    const streetTypes = new Set(["primary", "secondary", "tertiary", "residential"]);
    const roadWays = osm.filter((item) => {
      if (item.type !== "way" || !(item.geometry?.length > 1)) return false;
      const highway = item.tags?.highway;
      const name = item.tags?.name || "";
      if (streetTypes.has(highway)) return item.geometry.some(({lat,lon}) => inView(lat,lon));
      if (!["footway", "pedestrian", "steps", "path", "crossing"].includes(highway)) return false;
      if (/College Walk|Low Library Steps|Reunion Plaza|Revson Plaza/i.test(name)) return true;
      return item.geometry.some(({lat, lon}) => inBounds(lat, lon)
        && isMainCampus(lat,lon))
        && (item.tags.footway !== "sidewalk")
        && geometryLengthMeters(item.geometry) >= (highway === "steps" ? 2 : 4);
    });
    const campusNames = new Set(
      (window.BUILDINGS || []).filter((building) => building.campus === "Morningside").map((building) => normalizeBuildingName(building.name)),
    );
    const footprintById = new Map(buildings.map((building) => [building.id, building]));
    const groundHeight = (id, fallback) => {
      if (id === DIANA_CENTER_ID) return 26;
      if (id === LOW_LIBRARY_ID) return LOW_LIBRARY_HEIGHT;
      if (id === 274995776) return 40.35; // NYC Building Footprints, BIN 1084473.
      return CITY_ROOF_HEIGHTS[id] || fallback;
    };
    // Below-grade wings (Avery Extension) sit under a paved plaza, not above ground.
    const isUnderground = (tags) => tags?.location === "underground" || Number(tags?.layer) < 0;
    const undergroundWays = osm.filter((item) => item.type === "way" && item.tags?.building
      && item.geometry?.length > 3 && isUnderground(item.tags));
    const undergroundIds = new Set(undergroundWays.map((item) => item.id));
    const undergroundNames = new Set(undergroundWays.map((item) => normalizeBuildingName(item.tags.name)));
    const osmBuildings = osm
      .filter((item) => item.type === "way" && item.tags?.building && item.geometry?.length > 3
        && !isUnderground(item.tags))
      .map((item) => {
        const poly = CITY_FOOTPRINTS[item.id] || item.geometry.map((point) => [point.lat, point.lon]);
        const center = polygonCentroid(poly);
        const name = item.tags.name || (isMainCampus(...center) ? "University building" : "Neighborhood building");
        const buildingType = item.tags.building;
        const explicitHeight = Number.parseFloat(item.tags.height || "");
        const levelHeight = Number.parseFloat(item.tags["building:levels"] || "") * 3.25;
        return { item, building: {
          id: item.id,
          name,
          type: buildingType,
          levels: item.id === DIANA_CENTER_ID ? 7 : item.id === 738973812 ? 15 : item.tags["building:levels"],
          height: groundHeight(item.id, explicitHeight || levelHeight || footprintById.get(item.id)?.height
            || (buildingType === "university" ? 20 : buildingType === "dormitory" ? 28 : buildingType === "roof" ? 5 : 16)),
          poly,
        }, center };
      })
      .filter((entry) => inView(...entry.center));
    const coveredIds = new Set(osmBuildings.map(({building}) => building.id));
    const coveredNames = new Set(osmBuildings.map(({building}) => normalizeBuildingName(building.name)));
    const extraNamedFootprints = buildings
      .filter((building) => building.name && building.poly?.length > 3)
      .filter((building) => {
        const normalized = normalizeBuildingName(building.name);
        return LANDMARK_BY_NAME.has(building.name)
          || campusNames.has(normalized)
          || [...campusNames].some((name) => name && (normalized.includes(name) || name.includes(normalized)));
      })
      .filter((building) => !coveredIds.has(building.id) && !coveredNames.has(normalizeBuildingName(building.name)))
      .filter((building) => !undergroundIds.has(building.id) && !undergroundNames.has(normalizeBuildingName(building.name)))
      .map((building) => ({
        building: { ...building, height: groundHeight(building.id, building.height) },
        center: polygonCentroid(building.poly),
      }));
    // The surrounding city blocks (Barnard, east of Amsterdam, south of 114th, north of 120th):
    // every surveyed footprint whose centre falls inside the camera's view.
    const placed = [...osmBuildings, ...extraNamedFootprints, {building: HAMILTON_HALL}]
      .map(({building}) => building.poly);
    const overlapsPlaced = (poly, center) => placed.some((other) => pointInPolygon(...center, other)
      || pointInPolygon(...polygonCentroid(other), poly));
    const neighbourhood = [];
    for (const building of buildings) {
      if (!(building.poly?.length > 3) || coveredIds.has(building.id) || undergroundIds.has(building.id)) continue;
      if (extraNamedFootprints.some((entry) => entry.building.id === building.id)) continue;
      const center = polygonCentroid(building.poly);
      if (!inView(...center) || overlapsPlaced(building.poly, center)) continue;
      placed.push(building.poly);
      neighbourhood.push({
        building: {
          ...building,
          name: building.name || (isMainCampus(...center) ? "University building" : "Neighborhood building"),
          height: groundHeight(building.id, Number(building.height) || (Number(building.levels) || 5) * 3.3),
        },
        center,
      });
    }
    const centralBuildings = [
      ...osmBuildings,
      ...extraNamedFootprints,
      ...neighbourhood,
      { building: HAMILTON_HALL, center: polygonCentroid(HAMILTON_HALL.poly) },
    ]
      .map((entry) => ({ ...entry, depth: project(entry.center[0], entry.center[1], 0)[1] }))
      .sort((a, b) => a.depth - b.depth);
    const defs = `<defs>
      <style>
        .campus-block.campus-brick.campus-block-side-a { fill: #795750; stroke: #674137; stroke-width: .58; }
        .campus-block.campus-brick.campus-block-side-b { fill: #966d60; stroke: #674137; stroke-width: .58; }
        .campus-block.campus-brick.campus-block-roof { fill: #b5cbc6; stroke: #72918b; stroke-width: .76; }
        .campus-block.campus-brick.pupin.campus-block-side-a,
        .campus-block.campus-brick.pupin.campus-block-side-b { stroke-width: .42; }
        .campus-block.campus-brick.mat-buff.campus-block-side-a { fill: #a88866; stroke: #7a6047; }
        .campus-block.campus-brick.mat-buff.campus-block-side-b { fill: #c4a47f; stroke: #7a6047; }
        .campus-block.campus-brick.mat-limestone.campus-block-side-a { fill: #bdb3a1; stroke: #857b6a; }
        .campus-block.campus-brick.mat-limestone.campus-block-side-b { fill: #d8cfbd; stroke: #857b6a; }
        .campus-block.campus-brick.mat-dark.campus-block-side-a { fill: #5d4540; stroke: #3f2d29; }
        .campus-block.campus-brick.mat-dark.campus-block-side-b { fill: #76574e; stroke: #3f2d29; }
        .campus-block.campus-brick.mat-concrete.campus-block-side-a { fill: #a19e96; stroke: #6f6c66; }
        .campus-block.campus-brick.mat-concrete.campus-block-side-b { fill: #bebab1; stroke: #6f6c66; }
        .campus-block.campus-brick.mat-terracotta.campus-block-side-a { fill: #9c5d45; stroke: #6d3e2d; }
        .campus-block.campus-brick.mat-terracotta.campus-block-side-b { fill: #b87257; stroke: #6d3e2d; }
        .campus-block.campus-brick.context.campus-block-roof { fill: #a9aca6; stroke: #7b7f79; }
        .campus-block.campus-brick.mat-limestone.context.campus-block-roof { fill: #b9b8b0; }
        .campus-block.campus-brick.mat-dark.context.campus-block-roof { fill: #8f938e; }
        .campus-block.campus-brick.mat-concrete.campus-block-roof { fill: #9d9f9a; stroke: #737671; }
        .campus-roof-rim { fill: none; stroke: #d8e3df; stroke-width: .45; stroke-opacity: .82; pointer-events: none; }
        .campus-block.campus-brick.selected.campus-block-roof { fill: #c4d8d3; stroke: #644a31; stroke-width: 1.55; }
        .campus-block.northwest.campus-block-side-a { fill:#a5aba5; stroke:#667570; stroke-width:.68; }
        .campus-block.northwest.campus-block-side-b { fill:#c2c3b9; stroke:#667570; stroke-width:.68; }
        .campus-block.northwest.campus-block-roof { fill:#aeb7ad; stroke:#74847c; stroke-width:.7; }
        .campus-block.northwest-rooftop.campus-block-roof { fill:#c4cbc0; }
        .campus-block.uris.campus-block-side-a { fill:#a1a8a5; stroke:#697574; stroke-width:.65; }
        .campus-block.uris.campus-block-side-b { fill:#bcc1b9; stroke:#697574; stroke-width:.65; }
        .campus-block.uris.campus-block-roof { fill:#969b94; stroke:#65736f; stroke-width:.75; }
        .campus-block.uris-tower.campus-block-roof { fill:#7d8988; }
        .campus-block.uris-equipment.campus-block-side-a,
        .campus-block.uris-equipment.campus-block-side-b { fill:#788989; stroke-width:.44; }
        .campus-block.uris-equipment.campus-block-roof { fill:#adb4ad; }
        .campus-block.low.campus-block-side-a { fill: #c9c1b3; stroke: #827b6f; stroke-width: .65; }
        .campus-block.low.campus-block-side-b { fill: #ded6c8; stroke: #827b6f; stroke-width: .65; }
        .campus-block.low.campus-block-roof { fill: #e4ded2; stroke: #8d8679; stroke-width: .7; }
        .campus-block.low.low-rotunda.campus-block-roof { fill: #d6cfc1; }
        .campus-block.butler.campus-block-side-a { fill: #b8aa93; stroke: #786c5b; stroke-width: .65; }
        .campus-block.butler.campus-block-side-b { fill: #d1c3a9; stroke: #786c5b; stroke-width: .65; }
        .campus-block.butler.campus-block-roof { fill: #dbd2bf; stroke: #847865; stroke-width: .7; }
        .campus-block.butler.butler-upper.campus-block-roof { fill: #c9c2b2; stroke: #8b8170; }
        .campus-block.butler.butler-upper.campus-block-side-a { fill: #c5b9a3; }
        .campus-block.butler.butler-upper.campus-block-side-b { fill: #dcd1bc; }
        .campus-block.low.low-plinth.campus-block-side-a { fill: #8e8c88; stroke: #5f5d59; }
        .campus-block.low.low-plinth.campus-block-side-b { fill: #a6a39d; stroke: #5f5d59; }
        .campus-block.low.low-plinth.campus-block-roof { fill: #b3afa7; }
        .campus-block.uris.campus-block-side-a { fill:#b7bab7; stroke:#80857f; }
        .campus-block.uris.campus-block-side-b { fill:#d2d4d0; stroke:#80857f; }
        .campus-block.uris.campus-block-roof { fill:#8d8a83; stroke:#6c6a64; }
        .campus-block.uris-tower.campus-block-roof { fill:#a29f97; }
        .campus-block.uris-equipment.campus-block-side-a { fill:#a7aba8; }
        .campus-block.uris-equipment.campus-block-side-b { fill:#bfc2be; }
        .campus-block.uris-equipment.campus-block-roof { fill:#7d7b75; }
        .campus-block.uris-cooling.campus-block-side-a { fill:#9a9c98; stroke:#6c6f6b; stroke-width:.35; }
        .campus-block.uris-cooling.campus-block-side-b { fill:#b4b6b1; stroke:#6c6f6b; stroke-width:.35; }
        .campus-block.uris-cooling.campus-block-roof { fill:#8d908c; stroke:#6c6f6b; stroke-width:.35; }
        .campus-block.uris-fan.campus-block-side-a { fill:#a9aca8; stroke:#717470; stroke-width:.3; }
        .campus-block.uris-fan.campus-block-side-b { fill:#c3c5c1; stroke:#717470; stroke-width:.3; }
        .campus-block.uris-fan.campus-block-roof { fill:#4f5350; stroke:#b4b7b2; stroke-width:.45; }
        .campus-block.uris-bulkhead.campus-block-side-a { fill:#a9aca8; stroke:#7b7e7a; stroke-width:.35; }
        .campus-block.uris-bulkhead.campus-block-side-b { fill:#c6c8c4; stroke:#7b7e7a; stroke-width:.35; }
        .campus-block.uris-bulkhead.campus-block-roof { fill:#6f6d68; }
      </style>
      <filter id="campus-model-shadow" x="-20%" y="-30%" width="150%" height="170%">
        <feDropShadow dx="0" dy="13" stdDeviation="12" flood-color="#222" flood-opacity=".10"/>
      </filter>
      <pattern id="campus-paper-grid" width="22" height="22" patternUnits="userSpaceOnUse">
        <path d="M22 0H0V22" fill="none" stroke="#232321" stroke-opacity=".045" stroke-width=".7"/>
      </pattern>
      <pattern id="campus-grass-hatch" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
        <rect width="9" height="9" fill="#cbd9bc"/>
        <circle cx="2" cy="2" r=".55" fill="#8ea17c" opacity=".45"/><circle cx="6" cy="6" r=".38" fill="#f2f5ec"/>
      </pattern>
    </defs>`;

    const campusPaving = [
      // College Walk, between mapped north and south edge paths.
      [[-168,-11.5],[79,-11.5],[79,11.5],[-168,11.5]],
      // Low Plaza and the central forecourt at the foot of the library.
      [[-86,12],[0,12],[0,32],[-86,32]],
      [[-63,32],[-25,32],[-25,71],[-63,71]],
      // The Sundial axis leads past the twin fields to Butler Library.
      [[-53,-11],[-36,-11],[-36,-106],[-53,-106]],
      [[-91,-103],[5,-103],[5,-96],[-91,-96]],
    ];
    const tile = (west,south,east,north) => campusArea(project,[[west,south],[east,south],[east,north],[west,north]]);
    const brickBorders = [[-166,-10.8,78,-8],[-166,8,78,10.8],[-86,12,0,14],[-83,29,-4,31]]
      .map((bounds)=>`<path d="${tile(...bounds)}" fill="#ad7967" opacity=".82"/>`).join("");
    const plazaTiles = Array.from({length:18},(_,index)=>{
      const x=-64+(index%6)*6.6,y=24+Math.floor(index/6)*5.35;
      return `<path d="${tile(x,y,x+6.2,y+4.1)}" fill="#ad7967"/>
        <path d="${tile(x+1,y+.7,x+5.2,y+3.4)}" fill="#e8ddca"/>
        <path d="${tile(x+1.85,y+1.15,x+4.35,y+2.95)}" fill="#bd8e78"/>`;
    }).join("");
    const perimeter = CAMPUS_RECT.flatMap(([east,north],index)=>{
      const [endEast,endNorth]=CAMPUS_RECT[(index+1)%CAMPUS_RECT.length];
      const breaks=LOW_TERRACE_BREAKS.filter((y)=>y>Math.min(north,endNorth)&&y<Math.max(north,endNorth));
      if(endNorth<north) breaks.reverse();
      return [campusOffset(east,north),...breaks.map((y)=>campusOffset(east+(endEast-east)*(y-north)/(endNorth-north),y))];
    });
    const streetPerimeter=perimeter.map(({lat,lon})=>projectLevel(lat,lon));
    const groundPerimeter=perimeter.map(({lat,lon})=>project(lat,lon));
    const winding=streetPerimeter.reduce((sum,a,index)=>{
      const b=streetPerimeter[(index+1)%streetPerimeter.length];
      return sum+a[0]*b[1]-b[0]*a[1];
    },0);
    const cutBanks=streetPerimeter.map((a,index)=>{
      const next=(index+1)%streetPerimeter.length;
      const b=streetPerimeter[next];
      const c=groundPerimeter[next],d=groundPerimeter[index];
      if((b[0]-a[0])*winding>=0 || Math.max(a[1]-d[1],b[1]-c[1])<.1) return "";
      const seam=(level)=>[[a[0],a[1]+(d[1]-a[1])*level],[b[0],b[1]+(c[1]-b[1])*level]];
      return `<polygon points="${pointsAttr([a,b,c,d])}" fill="#aa9d87" stroke="#847866" stroke-width=".65"/>
        <g fill="none" stroke="#c0b39d" stroke-width=".55">${[.26,.5,.75].map((level)=>
          `<polyline points="${pointsAttr(seam(level))}"/>`).join("")}</g>`;
    }).join("");
    const plate = `${cutBanks}<path d="${campusArea(project,CAMPUS_RECT)}" fill="#f2eee5" stroke="#c9c0af" stroke-width="1" />
      <g fill="#e3dac8" stroke="#cdc0a8" stroke-width=".65">
        ${campusPaving.map((corners) => `<path d="${campusArea(project,corners)}"/>`).join("")}
      </g>`;

    const greenMarkup = greenWays.map((way) => {
      const center = polygonCentroid(way.geometry.map((point) => [point.lat, point.lon]));
      if (!inBounds(center[0], center[1], 0.00008)) return "";
      const insideCampus = isMainCampus(...center);
      if (!insideCampus && way.tags?.landuse !== "grass" && way.tags?.natural !== "grass") return "";
      return `<path class="campus-green-area" style="stroke:#80906d;stroke-width:.65" d="${polygonPath(project, way.geometry)}"><title>${escapeXml(way.id === 49432231 ? "South Field West" : way.id === 49432232 ? "South Field East" : way.tags.name || "Planting bed")}</title></path>`;
    }).join("");

    const undergroundPlazas = undergroundWays
      .filter((way) => isMainCampus(...polygonCentroid(way.geometry.map((point) => [point.lat, point.lon]))))
      .map((way) => `<path d="${polygonPath(project, way.geometry)}" fill="#e6ddcc" stroke="#bfb19a" stroke-width=".7"><title>${escapeXml((way.tags.name || "Below-grade building") + " (below the plaza)")}</title></path>`)
      .join("");

    const streets = [];
    const walks = [];
    const routeOnly = [];
    const plazas = [];
    const streetWidth = {primary: 12, secondary: 10, tertiary: 8, residential: 7};
    for (const way of roadWays) {
      const {highway, name, area, lanes} = way.tags;
      if (area === "yes") {
        plazas.push(`<path d="${polygonPath(project, way.geometry)}" fill="#ece4d4" stroke="#b6a78b" stroke-width=".75"/>`);
        continue;
      }
      for (const geometry of clipGeometryRuns(way.geometry, streetTypes.has(highway) ? STREET_BOUNDS : BOUNDS)) {
        if (streetTypes.has(highway)) {
          const width = clamp(Number(lanes) * 3.2 || streetWidth[highway], 6, 18);
          streets.push({path: pathForGeometry(project, geometry), width, geometry,
            major: highway === "primary" || highway === "secondary"});
          continue;
        }
        if (name === "College Walk") { routeOnly.push({points: geometry.map(({lat,lon}) => campusMeters(lat,lon)), factor: 1}); continue; }
        const main = way.id === 387468096 || way.id === 387468099 || way.id === 387468095;
        const steps = highway === "steps";
        walks.push({
          geometry,
          width: main ? 1 : highway === "pedestrian" ? 3 : 1.15,
          color: main ? "#9f8f72" : steps ? "#a59377" : "#b7aa95",
          dash: steps ? ' stroke-dasharray="1 2"' : "",
        });
      }
    }
    const walkRuns = connectWalkNetwork(walks, {
      streets: streets.map(({geometry,width}) => ({line: geometry.map(({lat,lon}) => campusMeters(lat,lon)), width})),
      buildings: centralBuildings.map(({building}) => building.poly.map(([lat,lon]) => campusMeters(lat,lon))),
      paved: [
        ...campusPaving,
        ...LOW_TERRACE_PAVING,
        ...roadWays.filter((way) => way.tags.area === "yes")
          .map((way) => way.geometry.map(({lat,lon}) => campusMeters(lat,lon))),
        ...undergroundWays.map((way) => way.geometry.map(({lat,lon}) => campusMeters(lat,lon))),
      ],
    });
    const connectedWalks = walkRuns.map(({geometry,width,color,dash}) =>
      `<path d="${pathForGeometry(project, geometry)}" stroke="${color}" stroke-width="${width}"${dash}/>`);
    const route = drawWalkingRoute(project, centralBuildings, [
      ...walkRuns.map(({geometry,dash}) => ({points: geometry.map(({lat,lon}) => campusMeters(lat,lon)), factor: dash ? 1.2 : 1})),
      ...streets.map(({geometry}) => ({points: geometry.map(({lat,lon}) => campusMeters(lat,lon)), factor: 1.05})),
      ...routeOnly,
    ], ([east,north]) => {
      // Strictly on screen, clear of the frame edge.
      const {lat,lon} = campusOffset(east,north);
      const [x,y] = projectLevel(lat,lon);
      const inset = viewMargin + 45 / MODEL_STATE.zoom;
      return x > viewWindow.left + inset && x < viewWindow.right - inset - 150 / MODEL_STATE.zoom
        && y > viewWindow.top + inset && y < viewWindow.bottom - inset;
    });
    const roadMarkup = MODEL_STATE.roads ? `<g fill="none" stroke-linecap="round" stroke-linejoin="round">
      ${streets.map(({path,width}) => `<path d="${path}" stroke="#9b968a" stroke-width="${width + 2}"/>`).join("")}
      ${streets.map(({path,width,major}) => `<path d="${path}" stroke="${major ? "#e4d7bd" : "#ede8df"}" stroke-width="${width}"/>`).join("")}
      ${plazas.join("")}${connectedWalks.join("")}
    </g>` : "";

    const stairTreads = [[12,22,18,-84,-4],[56,72,23,-62,-25]].map(([start,end,count,west,eastEdge]) =>
      Array.from({length:count}, (_, index) => {
        const a=start+(end-start)*index/count;
        const b=start+(end-start)*(index+1)/count;
        const place=(east,north,level)=>{
          const p=campusOffset(east,north);
          const anchor=campusOffset(-44,level);
          return projectLevel(p.lat,p.lon,campusElevation(anchor.lat,anchor.lon));
        };
        const tread=[place(west,a,b),place(eastEdge,a,b),place(eastEdge,b,b),place(west,b,b)];
        const riser=[place(west,a,a),place(eastEdge,a,a),tread[1],tread[0]];
        return `<polygon points="${pointsAttr(tread)}" fill="#e1d8c9" stroke="#b9ab98" stroke-width=".36"/>
          <polygon points="${pointsAttr(riser)}" fill="#aa9e8d" stroke="none"/>`;
      }).join("")).join("");
    const trees = campusTrees(project,centralBuildings);
    const monuments = LANDMARKS.filter((item)=>item.kind==="gate" || item.kind==="statue")
      .map((item)=>item.kind==="gate" ? drawGate(projectLevel,item,MODEL_STATE.selected)
        : drawAlmaMater(projectLevel,item,MODEL_STATE.selected));
    const buildingLayers = renderBuildingSurfaces([
      ...centralBuildings.map(({building,center})=>{
        const base=campusElevation(...center);
        const buildingProject=(lat,lng,z=0)=>projectLevel(lat,lng,z+base);
        const model=drawBuilding(buildingProject,building,MODEL_STATE.selected,isMainCampus(...center));
        // Surface depths must use the same absolute level as their projected vertices.
        model?.faces.forEach((face)=>{face.offset+=base;});
        return model;
      }).filter(Boolean),
      {faces:lowLibraryTerrace(projectLevel)},
      ...trees.map(({faces})=>({faces})),
      ...monuments,
      revsonPlaza(projectLevel),
      ...SCULPTURES.map((item)=>drawSculpture(projectLevel,item,MODEL_STATE.selected)),
    ]);
    const roadLabels = drawRoadLabels(projectLevel, roadWays, centralBuildings.filter(({center}) => isMainCampus(...center)));

    const tooltip = host.parentElement?.querySelector(".campus-building-tooltip");
    if (tooltip) tooltip.hidden = true;
    // Ground, roads and buildings are tens of thousands of shapes. Drawn as one SVG image they
    // rasterize once; a live document that size makes every change on the page slow.
    const frame = {
      left: viewWindow.left, top: viewWindow.top,
      width: viewWindow.right - viewWindow.left, height: viewWindow.bottom - viewWindow.top,
    };
    const baked = bakeCampusArt(`${plate}
        <g>${undergroundPlazas}${greenMarkup}${brickBorders}${plazaTiles}${trees.map(({trunk})=>trunk).join("")}</g>
        <g>${roadMarkup}${route.under}<g fill="none" stroke="#a3947b" stroke-width=".68">${MODEL_STATE.roads ? stairTreads : ""}</g></g>
        <g>${buildingLayers.art}</g>`, defs, frame);
    const artBox = `x="${frame.left.toFixed(1)}" y="${frame.top.toFixed(1)}" width="${frame.width.toFixed(1)}" height="${frame.height.toFixed(1)}" preserveAspectRatio="none"`;
    host.innerHTML = `${defs}
      <rect width="${VIEW.width}" height="${VIEW.height}" fill="url(#campus-paper-grid)" opacity=".55"/>
      <g id="campus-model-camera">
        ${baked.previous ? `<image id="campus-model-art-previous" href="${baked.previous}" ${artBox}/>` : ""}
        <image id="campus-model-art" href="${baked.url}" ${artBox}/>
        <g id="campus-model-buildings">${buildingLayers.hits}</g>
        <g id="campus-model-route" pointer-events="none">${route.over}</g>
        <g id="campus-model-transit">${drawSubwayEntrance(project)}</g>
        <g id="campus-model-labels">${roadLabels}</g>
        <g id="campus-model-course-pointers">${drawCoursePointers(project, centralBuildings)}</g>
        <g id="campus-model-live-points"></g>
      </g>`;
    // Keep the last picture under the new one until it has decoded, so a redraw never flashes.
    const art = host.querySelector("#campus-model-art");
    const retire = () => {
      host.querySelector("#campus-model-art-previous")?.remove();
      if (baked.previous) URL.revokeObjectURL(baked.previous);
    };
    if (art) {
      art.addEventListener("load", retire, { once: true });
      art.addEventListener("error", retire, { once: true });
    }
    window.updateCampusLivePoints(window.CAMPUS_LIVE_POINTS, project);
    applyCampusCamera();
    if (loading) loading.hidden = true;
    const fallback = document.querySelector("#map-fallback");
    if (fallback) fallback.hidden = true;
    const angleLabel = document.querySelector("#campus-model-angle");
    if (angleLabel) angleLabel.textContent = `AZ ${Math.round(MODEL_STATE.rotation)}° · EL ${Math.round(MODEL_STATE.pitch)}°`;
  }

  function applyCampusCamera() {
    const camera = document.querySelector("#campus-model-camera");
    if (!camera) return;
    const cx = VIEW.centerX;
    const cy = VIEW.centerY;
    camera.setAttribute("transform", `translate(${MODEL_STATE.panX} ${MODEL_STATE.panY}) translate(${cx} ${cy}) scale(${MODEL_STATE.zoom}) translate(${-cx} ${-cy})`);
  }

  function focusCampusModel(name) {
    const alias = String(name || "").trim().toLowerCase();
    const exact = LANDMARKS.find((item) => item.name.toLowerCase() === alias || item.label.toLowerCase() === alias);
    const partial = alias && LANDMARKS.find((item) => item.name.toLowerCase().includes(alias) || item.label.toLowerCase().includes(alias));
    const landmark = exact || partial || null;
    const footprints = [HAMILTON_HALL, ...(window.CAMPUS_3D?.buildings || [])];
    const building = alias && (footprints.find((item) => item.name?.toLowerCase() === alias)
      || footprints.find((item) => item.name && item.name.toLowerCase().includes(alias)));
    const sculpture = SCULPTURES.find((item) => item.name.toLowerCase() === alias);
    const selected = sculpture?.name || landmark?.name || building?.name || String(name || "").trim();
    MODEL_STATE.selected = selected;
    renderCampusModel(selected);
    if (window.updateMapLinks) updateMapLinks(name || "Columbia University");
  }

  function bindCampusModelControls() {
    const viewport = document.querySelector("#campus-model-viewport");
    if (viewport) {
      const tooltip = document.createElement("div");
      tooltip.className = "campus-building-tooltip";
      tooltip.hidden = true;
      tooltip.setAttribute("aria-hidden","true");
      const name = document.createElement("strong");
      const tag = document.createElement("span");
      tooltip.append(name,tag);
      viewport.append(tooltip);
      let activeNode;
      const show = (event) => {
        const node = event.target.closest("[data-building]");
        if (!node || node === activeNode) return;
        activeNode?.classList.remove("hovered");
        activeNode = node;
        node.classList.add("hovered");
        name.textContent = node.dataset.building;
        tag.textContent = node.dataset.buildingTag;
        tooltip.hidden = false;
        const frame = viewport.getBoundingClientRect();
        const dot = node.getBoundingClientRect();
        const x = dot.left + dot.width/2 - frame.left;
        const y = dot.top - frame.top;
        tooltip.style.left = `${clamp(x-tooltip.offsetWidth/2,5,Math.max(5,frame.width-tooltip.offsetWidth-5))}px`;
        tooltip.style.top = `${y>tooltip.offsetHeight+10 ? y-tooltip.offsetHeight-8 : y+dot.height+8}px`;
      };
      const hide = (event) => {
        if (!activeNode || activeNode.contains(event.relatedTarget)) return;
        activeNode.classList.remove("hovered");
        tooltip.hidden = true;
        activeNode = null;
      };
      viewport.addEventListener("pointerover",show);
      viewport.addEventListener("pointerout",hide);
      viewport.addEventListener("focusin",show);
      viewport.addEventListener("focusout",hide);
      viewport.addEventListener("keydown",(event)=>{
        if(event.key==="Escape") tooltip.hidden=true;
      });
    }
    viewport?.addEventListener("click", (event) => {
      const pin = event.target.closest("[data-campus-landmark]");
      if (pin) focusCampusModel(pin.dataset.campusLandmark);
      const buildingNode = event.target.closest("[data-building]");
      if (buildingNode?.dataset.building && !/^(University|Neighborhood) building$|^Building$/i.test(buildingNode.dataset.building)) {
        focusCampusModel(buildingNode.dataset.building);
      }
    });
    document.querySelectorAll("[data-model-toggle]").forEach((button) => {
      button.addEventListener("click", () => {
        const mode = button.dataset.modelToggle;
        MODEL_STATE[mode] = !MODEL_STATE[mode];
        button.classList.toggle("active", MODEL_STATE[mode]);
        renderCampusModel();
      });
    });
    document.querySelector("[data-model-reset]")?.addEventListener("click", () => {
      MODEL_STATE.selected = "";
      renderCampusModel();
    });
    const svg = document.querySelector("#campus-model-svg");
    const shell = svg?.closest?.(".campus-model-shell");
    if (shell && typeof ResizeObserver !== "undefined") {
      const updateHeight = () => {
        if (!shell.getClientRects().length) return;
        const top = Math.round(shell.getBoundingClientRect().top + window.scrollY);
        shell.style.setProperty("--campus-map-top", `${top}px`);
      };
      const observer = new ResizeObserver(updateHeight);
      observer.observe(shell);
      const header = document.querySelector(".topbar");
      if (header) observer.observe(header);
      window.addEventListener("resize",updateHeight);
      updateHeight();
    }

  }

  window.updateCampusLivePoints = (points = [], projection) => {
    window.CAMPUS_LIVE_POINTS = points;
    const group = document.querySelector("#campus-model-live-points");
    if (!group) return;
    const base = makeProjection(MODEL_STATE.rotation, MODEL_STATE.pitch);
    const project = projection || ((lat, lon) => base(lat, lon, campusElevation(lat, lon)));
    group.replaceChildren();
    for (const point of points) {
      if (!Number.isFinite(point.latitude) || !Number.isFinite(point.longitude) ||
        point.latitude < 40.804 || point.latitude > 40.811 ||
        point.longitude < -73.967 || point.longitude > -73.957) continue;
      const [x, y] = project(point.latitude, point.longitude);
      const marker = document.createElementNS("http://www.w3.org/2000/svg", "circle");
      marker.setAttribute("cx", x);
      marker.setAttribute("cy", y);
      marker.setAttribute("r", "7");
      marker.setAttribute("class", point.self ? "campus-live-self" : "campus-live-friend");
      const title = document.createElementNS(marker.namespaceURI, "title");
      title.textContent = point.name;
      marker.append(title);
      group.append(marker);
    }
  };

  window.renderCampusModel = renderCampusModel;
  window.focusCampusModel = focusCampusModel;
  let lastCourseState = "";
  window.updateCampusCourseTargets = (targets = [], { route } = {}) => {
    // Redrawing the campus costs most of a second; skip it when nothing on the map changes.
    const next = JSON.stringify([targets, route || []]);
    if (next === lastCourseState && MODEL_STATE.built) {
      window.dispatchEvent(new CustomEvent("campus-route", { detail: window.CAMPUS_ROUTE_RESULT }));
      return;
    }
    lastCourseState = next;
    window.CAMPUS_MODEL_COURSE_TARGETS = Array.isArray(targets) ? targets : [];
    MODEL_STATE.route = Array.isArray(route) ? route : [];
    if (MODEL_STATE.built) renderCampusModel();
  };
  bindCampusModelControls();
  renderCampusModel();
  window.CAMPUS_MODEL_INITIALIZED = true;
})();
