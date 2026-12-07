// Konoha: aldea, torre del Hokage, monte Hokage, muralla, puerta, lago, puesto Ichiraku, bosque.
// Todo con InstancedMesh (pocas llamadas de dibujo). Las colisiones vienen de MapData (compartidas con el servidor).
function crearMapaKonoha(scene, seed) {
    const map = MapData.generate(seed);
    const lamb = c => new THREE.MeshLambertMaterial({ color: c });
    const basicM = c => new THREE.MeshBasicMaterial({ color: c });

    function canvasTex(w, h, draw) {
        const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
        draw(cv.getContext('2d'), w, h);
        const t = new THREE.CanvasTexture(cv); t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; return t;
    }

    // Mallas instanciadas: items = [{x,y,z,sx,sy,sz,ry,c}]
    function inst(geo, items, basic) {
        const m = new THREE.InstancedMesh(geo, basic ? basicM(0xffffff) : lamb(0xffffff), Math.max(1, items.length));
        const d = new THREE.Object3D(), col = new THREE.Color();
        items.forEach((it, i) => {
            d.position.set(it.x, it.y, it.z); d.rotation.set(0, it.ry || 0, 0); d.scale.set(it.sx, it.sy, it.sz); d.updateMatrix();
            m.setMatrixAt(i, d.matrix); col.setHex(it.c); m.setColorAt(i, col);
        });
        m.count = items.length;
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
        m.frustumCulled = false; scene.add(m); return m;
    }
    const mesh = (geo, color, x, y, z, sx, sy, sz, basic) => {
        const m = new THREE.Mesh(geo, basic ? basicM(color) : lamb(color)); m.position.set(x, y, z); m.scale.set(sx, sy, sz); scene.add(m); return m;
    };

    const box = new THREE.BoxGeometry(1, 1, 1);
    const cyl8 = new THREE.CylinderGeometry(1, 1, 1, 8);
    const cyl12 = new THREE.CylinderGeometry(1, 1, 1, 12);
    const coneG = new THREE.ConeGeometry(1, 1, 7);
    const pyr = new THREE.ConeGeometry(1, 1, 4).rotateY(Math.PI / 4);
    const sph = new THREE.SphereGeometry(1, 8, 6);

    /* ---- suelo y calles ---- */
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(500, 500), lamb(0x5f9f4e)); floor.rotation.x = -Math.PI / 2; scene.add(floor);
    const village = new THREE.Mesh(new THREE.PlaneGeometry(142, 142), lamb(0xc8b68c)); village.rotation.x = -Math.PI / 2; village.position.y = 0.02; scene.add(village);
    mesh(box, 0xa9a396, 0, 0.05, 10, 15, 0.06, 140);            // calle principal N-S
    mesh(box, 0xa9a396, 0, 0.05, 8, 140, 0.06, 11);             // calle E-O
    mesh(cyl12, 0x9a948a, 0, 0.07, 8, 11, 0.08, 11);            // plaza central

    /* ---- casas ---- */
    const roofCols = [0xb5532f, 0x8a3f2a, 0x5f6478], wallCols = [0xe6d8b8, 0xd9c9a3, 0xeadfc4];
    const walls = [], roofs = [], doors = [], wins = [];
    map.houses.forEach((h, i) => {
        walls.push({ x: h.x, y: h.h / 2, z: h.z, sx: 9, sy: h.h, sz: 9, c: wallCols[i % 3] });
        roofs.push({ x: h.x, y: h.h + 1.3, z: h.z, sx: 7.7, sy: 2.6, sz: 7.7, c: roofCols[h.roof] });
        const dir = h.x < 0 ? 1 : -1;                              // puerta hacia la calle central
        doors.push({ x: h.x + dir * 4.52, y: 1.1, z: h.z, sx: 0.12, sy: 2.2, sz: 1.5, c: 0x5a3a22 });
        wins.push({ x: h.x + dir * 4.52, y: h.h * 0.62, z: h.z - 2.8, sx: 0.12, sy: 1.1, sz: 1.1, c: 0xf2d27a });
        wins.push({ x: h.x + dir * 4.52, y: h.h * 0.62, z: h.z + 2.8, sx: 0.12, sy: 1.1, sz: 1.1, c: 0xf2d27a });
    });
    inst(box, walls); inst(pyr, roofs); inst(box, doors); inst(box, wins, true);

    /* ---- torre del Hokage ---- */
    const T = map.tower;
    mesh(cyl8, 0xb8402c, T.x, 7, T.z, 7, 14, 7);
    mesh(cyl8, 0xe9d9b0, T.x, 17, T.z, 5.4, 6, 5.4);
    mesh(coneG, 0xc0462a, T.x, 23.5, T.z, 7.8, 7, 7.8);
    mesh(cyl8, 0xe9d9b0, T.x, 28, T.z, 1.2, 3, 1.2);
    mesh(box, 0x3a2a20, T.x, 14.2, T.z, 7.8, 0.5, 7.8);
    const fire = canvasTex(128, 128, (g, w, h) => {
        g.fillStyle = '#b01e1e'; g.fillRect(0, 0, w, h); g.strokeStyle = '#f4ead0'; g.lineWidth = 6; g.strokeRect(6, 6, w - 12, h - 12);
        g.fillStyle = '#f4ead0'; g.font = 'bold 92px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('火', w / 2, h / 2 + 4);
    });
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(5, 5), new THREE.MeshBasicMaterial({ map: fire })); plate.position.set(T.x, 10, T.z + 7.1); scene.add(plate);

    /* ---- monte Hokage (decorado, fuera de la arena) ---- */
    mesh(box, 0x7a6b5a, 0, 38, -104, 230, 76, 40);
    inst(coneG, [{ x: -85, y: 30, z: -100, sx: 38, sy: 70, sz: 30, c: 0x6a5c4c }, { x: 90, y: 28, z: -100, sx: 42, sy: 66, sz: 30, c: 0x6a5c4c }]);
    const fx = [-33, -11, 11, 33], heads = [], hairs = [], noses = [], brows = [], eyes = [];
    fx.forEach((x, i) => {
        heads.push({ x, y: 40, z: -82.5, sx: 14, sy: 17, sz: 9, c: 0xd9ceb0 });
        hairs.push({ x, y: 49.5, z: -82.5, sx: 15, sy: 4, sz: 10, c: [0xaaa08a, 0xe0d8c0, 0xaaa08a, 0xc9bda0][i] });
        noses.push({ x, y: 38.5, z: -77.5, sx: 2.4, sy: 6, sz: 2.4, c: 0xc2b698 });
        brows.push({ x, y: 43.5, z: -78, sx: 11, sy: 1.4, sz: 1.6, c: 0xa89c80 });
        eyes.push({ x: x - 3.2, y: 42, z: -77.8, sx: 2.4, sy: 0.8, sz: 1, c: 0x3a3226 }, { x: x + 3.2, y: 42, z: -77.8, sx: 2.4, sy: 0.8, sz: 1, c: 0x3a3226 });
    });
    inst(box, heads); inst(box, hairs); inst(box, noses); inst(box, brows); inst(box, eyes);

    /* ---- muralla y puerta ---- */
    const W = 71, wallItems = [
        { x: 0, y: 2, z: -W, sx: 144, sy: 4, sz: 1.6, c: 0x8d7d6a }, { x: -W, y: 2, z: 0, sx: 1.6, sy: 4, sz: 142, c: 0x8d7d6a }, { x: W, y: 2, z: 0, sx: 1.6, sy: 4, sz: 142, c: 0x8d7d6a },
        { x: -41, y: 2, z: W, sx: 62, sy: 4, sz: 1.6, c: 0x8d7d6a }, { x: 41, y: 2, z: W, sx: 62, sy: 4, sz: 1.6, c: 0x8d7d6a }
    ];
    inst(box, wallItems);
    const G = map.gate;
    inst(box, [
        { x: -G.px, y: 4.5, z: G.z, sx: 3, sy: 9, sz: 3, c: 0xb8402c }, { x: G.px, y: 4.5, z: G.z, sx: 3, sy: 9, sz: 3, c: 0xb8402c },
        { x: 0, y: 9.4, z: G.z, sx: 25, sy: 1.6, sz: 3.6, c: 0xb8402c }, { x: 0, y: 11, z: G.z, sx: 27, sy: 0.9, sz: 4.4, c: 0x3a2a20 }
    ]);
    const leaf = canvasTex(128, 128, (g, w, h) => {
        g.fillStyle = '#f4ead0'; g.beginPath(); g.arc(64, 64, 58, 0, 6.3); g.fill();
        g.strokeStyle = '#222'; g.lineWidth = 7; g.beginPath();
        for (let a = 0; a < 11; a += 0.15) { const r = 4 + a * 4.2, x = 62 + Math.cos(a) * r * 0.9, y = 70 + Math.sin(a) * r * 0.9; a ? g.lineTo(x, y) : g.moveTo(x, y); }
        g.stroke(); g.fillStyle = '#222'; g.beginPath(); g.moveTo(64, 14); g.lineTo(100, 40); g.lineTo(28, 40); g.fill();
    });
    const sign = new THREE.Mesh(new THREE.CircleGeometry(3.4, 24), new THREE.MeshBasicMaterial({ map: leaf })); sign.position.set(0, 9.4, G.z - 1.9); sign.rotation.y = Math.PI; scene.add(sign);
    const sign2 = sign.clone(); sign2.position.z = G.z + 1.9; sign2.rotation.y = 0; scene.add(sign2);

    /* ---- árboles del bosque ---- */
    const treeCols = [0x2f7a36, 0x3a8a3a, 0x27682e];
    inst(cyl8, map.trees.map(t => ({ x: t.x, y: 3 * t.s, z: t.z, sx: 0.9 * t.s, sy: 6 * t.s, sz: 0.9 * t.s, c: 0x5c3a1e })));
    inst(coneG, map.trees.map((t, i) => ({ x: t.x, y: 7.5 * t.s, z: t.z, sx: 4 * t.s, sy: 6.5 * t.s, sz: 4 * t.s, c: treeCols[i % 3] })));
    inst(coneG, map.trees.map((t, i) => ({ x: t.x, y: 11.5 * t.s, z: t.z, sx: 2.9 * t.s, sy: 5.5 * t.s, sz: 2.9 * t.s, c: treeCols[(i + 1) % 3] })));
    // árboles lejanos de fondo (sin colisión)
    const far = [];
    for (let i = 0; i < 40; i++) { const a = i / 40 * 6.283, d = 88 + (i * 37 % 14); far.push({ x: Math.cos(a) * d, y: 8, z: Math.sin(a) * d, sx: 5, sy: 16, sz: 5, c: treeCols[i % 3] }); }
    inst(coneG, far.filter(f => f.z > -78));

    /* ---- cajas, barriles, postes, puesto Ichiraku ---- */
    inst(box, map.crates.map((c, i) => ({ x: c.x, y: 1.5, z: c.z, sx: 3, sy: 3, sz: 3, ry: i * 0.4, c: [0xa07040, 0x8d6236][i % 2] })));
    inst(cyl8, map.barrels.map(b => ({ x: b.x, y: 1, z: b.z, sx: 1, sy: 2, sz: 1, c: 0x8a5a2a })));
    inst(cyl8, map.posts.map(p => ({ x: p.x, y: 1.75, z: p.z, sx: 0.5, sy: 3.5, sz: 0.5, c: 0x7a5230 })));
    inst(box, map.posts.map(p => ({ x: p.x, y: 3.4, z: p.z, sx: 1.1, sy: 0.3, sz: 1.1, c: 0xb8402c })));
    const S = map.stand;
    mesh(box, 0x9a7048, S.x, 1.2, S.z, S.hw * 2, 2.4, S.hd * 2);
    mesh(box, 0xb8402c, S.x, 3.7, S.z, S.hw * 2 + 1, 0.3, S.hd * 2 + 1);
    [-1.8, 0, 1.8].forEach(dx => mesh(box, 0xf4ead0, S.x + dx, 2.8, S.z - S.hd - 0.55, 1.4, 1.2, 0.08));
    const ichi = canvasTex(256, 64, (g, w, h) => { g.fillStyle = '#b8402c'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.font = 'bold 34px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('ICHIRAKU RAMEN', w / 2, h / 2); });
    const ib = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 1.35), new THREE.MeshBasicMaterial({ map: ichi })); ib.position.set(S.x, 4.7, S.z - S.hd - 0.6); ib.rotation.y = Math.PI; scene.add(ib);

    /* ---- farolillos rojos a lo largo de la calle ---- */
    const poles = [], lanterns = [];
    for (let z = -28; z <= 60; z += 11) for (const sx of [-8.5, 8.5]) {
        poles.push({ x: sx, y: 2, z, sx: 0.12, sy: 4, sz: 0.12, c: 0x4a3322 });
        lanterns.push({ x: sx, y: 3.9, z, sx: 0.55, sy: 0.75, sz: 0.55, c: 0xff4a22 });
    }
    inst(cyl8, poles); inst(sph, lanterns, true);

    /* ---- lago con agua animada ---- */
    const L = map.lake;
    const water = mesh(new THREE.CircleGeometry(L.r, 28).rotateX(-Math.PI / 2), 0x3a8fd0, L.x, 0.06, L.z, 1, 1, 1, true);
    const shore = mesh(new THREE.CircleGeometry(L.r + 1.4, 28).rotateX(-Math.PI / 2), 0xb9a77a, L.x, 0.04, L.z, 1, 1, 1);

    /* ---- nubes que se mueven ---- */
    const cloudItems = [];
    for (let i = 0; i < 12; i++) {
        const cx = (i * 61 % 300) - 150, cz = (i * 97 % 220) - 160, cy = 55 + (i % 4) * 6;
        cloudItems.push({ x: cx, y: cy, z: cz, sx: 16, sy: 4, sz: 9, c: 0xffffff }, { x: cx + 9, y: cy + 1.5, z: cz + 2, sx: 11, sy: 4, sz: 7, c: 0xf4f8ff }, { x: cx - 8, y: cy - 0.5, z: cz - 1, sx: 10, sy: 3.5, sz: 7, c: 0xf0f4fa });
    }
    const clouds = inst(sph, cloudItems, true);
    const dummy = new THREE.Object3D(), tmp = new THREE.Matrix4();
    let cloudT = 0;

    return {
        boxes: map.boxes,
        update(dt, t) {
            water.material.color.setHSL(0.57, 0.6, 0.5 + Math.sin(t * 1.4) * 0.03);
            cloudT += dt;
            for (let i = 0; i < cloudItems.length; i++) {
                const it = cloudItems[i];
                let x = it.x + cloudT * (1.2 + (i % 3) * 0.5);
                x = ((x + 190) % 380) - 190;
                dummy.position.set(x, it.y, it.z); dummy.scale.set(it.sx, it.sy, it.sz); dummy.rotation.set(0, 0, 0); dummy.updateMatrix();
                clouds.setMatrixAt(i, dummy.matrix);
            }
            clouds.instanceMatrix.needsUpdate = true;
        }
    };
}
