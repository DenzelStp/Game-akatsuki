// Dibuja el mapa a partir de MapData (mismo mapa en todos los clientes y en el servidor).
// Devuelve las cajas de colisión compartidas.
function crearMapaKonoha(scene, seed) {
    const map = MapData.generate(seed);

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshLambertMaterial({ color: 0x2e8b57 }));
    floor.rotation.x = -Math.PI / 2;
    scene.add(floor);

    const lake = new THREE.Mesh(new THREE.CylinderGeometry(20, 20, 0.2, 32), new THREE.MeshBasicMaterial({ color: 0x3498db }));
    lake.position.set(-30, 0.1, -30);
    scene.add(lake);

    const towerSize = map.tower.half * 2;
    const tower = new THREE.Mesh(
        new THREE.BoxGeometry(towerSize, 35, towerSize),
        new THREE.MeshLambertMaterial({ color: 0xc0392b })
    );
    tower.position.set(map.tower.x, 17.5, map.tower.z);
    scene.add(tower);

    const trunkGeo = new THREE.CylinderGeometry(1, 1, 6, 6);
    const trunkMat = new THREE.MeshLambertMaterial({ color: 0x5c3a1e });
    const topGeo = new THREE.SphereGeometry(3.5, 6, 6);
    const topMat = new THREE.MeshLambertMaterial({ color: 0x228b22 });

    map.trees.forEach(t => {
        const tree = new THREE.Group();
        const trunk = new THREE.Mesh(trunkGeo, trunkMat);
        trunk.position.y = 3;
        tree.add(trunk);
        const top = new THREE.Mesh(topGeo, topMat);
        top.position.y = 7;
        tree.add(top);
        tree.position.set(t.x, 0, t.z);
        scene.add(tree);
    });

    const crateGeo = new THREE.BoxGeometry(MapData.CRATE_HALF * 2, 3, MapData.CRATE_HALF * 2);
    const crateMat = new THREE.MeshLambertMaterial({ color: 0x8e44ad });
    map.crates.forEach(c => {
        const crate = new THREE.Mesh(crateGeo, crateMat);
        crate.position.set(c.x, 1.5, c.z);
        scene.add(crate);
    });

    return map.boxes;
}
