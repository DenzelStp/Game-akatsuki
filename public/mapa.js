// mapa.js - Generación del mapa 3D de Konoha
function crearMapaKonoha(scene) {
    const colliders = []; // Array de cajas de colisión (Box3)

    // 1. EL SUELO (Césped)
    const floorGeo = new THREE.PlaneGeometry(200, 200);
    const floorMat = new THREE.MeshLambertMaterial({ color: 0x2e8b57 });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    scene.add(floor);

    // 2. EL LAGO
    const lakeGeo = new THREE.CylinderGeometry(20, 20, 0.2, 32);
    const lakeMat = new THREE.MeshBasicMaterial({ color: 0x3498db });
    const lake = new THREE.Mesh(lakeGeo, lakeMat);
    lake.position.set(-30, 0.1, -30);
    scene.add(lake);

    // 3. LA TORRE DEL HOKAGE (Caja grande roja)
    const towerGeo = new THREE.BoxGeometry(25, 35, 25);
    const towerMat = new THREE.MeshLambertMaterial({ color: 0xc0392b });
    const tower = new THREE.Mesh(towerGeo, towerMat);
    tower.position.set(40, 17.5, 40);
    scene.add(tower);
    
    // Agregar colisión de la torre
    colliders.push(new THREE.Box3().setFromObject(tower));

    // 4. EL BOSQUE (Árboles Low-Poly)
    const trunkGeo = new THREE.CylinderGeometry(1, 1, 6, 6);
    const trunkMat = new THREE.MeshLambertMaterial({ color: 0x5c3a1e });
    const topGeo = new THREE.SphereGeometry(3.5, 6, 6);
    const topMat = new THREE.MeshLambertMaterial({ color: 0x228b22 });

    for (let i = 0; i < 40; i++) {
        const tree = new THREE.Group();
        
        const trunk = new THREE.Mesh(trunkGeo, trunkMat);
        trunk.position.y = 3;
        tree.add(trunk);

        const top = new THREE.Mesh(topGeo, topMat);
        top.position.y = 7;
        tree.add(top);

        // Posiciones aleatorias (Zona Norte)
        tree.position.set((Math.random() - 0.5) * 150, 0, (Math.random() - 1) * 80 - 10);
        scene.add(tree);

        // Colisión del árbol (Hacemos la caja un poco más pequeña para no chocar con las hojas)
        const hitBox = new THREE.Box3().setFromObject(tree);
        hitBox.expandByScalar(-2); 
        colliders.push(hitBox);
    }

    // 5. CAJAS DE SUMINISTROS (Para cubrirse)
    const crateGeo = new THREE.BoxGeometry(3, 3, 3);
    const crateMat = new THREE.MeshLambertMaterial({ color: 0x8e44ad });
    for (let i = 0; i < 15; i++) {
        const crate = new THREE.Mesh(crateGeo, crateMat);
        crate.position.set((Math.random() - 0.5) * 100, 1.5, (Math.random() - 0.5) * 100);
        scene.add(crate);
        colliders.push(new THREE.Box3().setFromObject(crate));
    }

    return colliders; // Devolvemos las cajas de colisión al cliente
}
