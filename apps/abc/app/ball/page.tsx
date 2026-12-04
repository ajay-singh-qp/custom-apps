"use client"

import React, { useEffect, useRef } from "react"
import * as THREE from "three"
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls"

export default function BallPage() {
  const mountRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const mount = mountRef.current
    if (!mount) return

    // Scene, camera, renderer
    const scene = new THREE.Scene()
    scene.background = new THREE.Color(0xf0f0f0)

    const width = mount.clientWidth
    const height = mount.clientHeight

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100)
    camera.position.set(0, 0, 4)

    const renderer = new THREE.WebGLRenderer({ antialias: true })
    renderer.setSize(width, height)
    renderer.setPixelRatio(window.devicePixelRatio || 1)
    mount.appendChild(renderer.domElement)

    // Lighting
    const hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 0.6)
    hemi.position.set(0, 1, 0)
    scene.add(hemi)

    const dir = new THREE.DirectionalLight(0xffffff, 0.8)
    dir.position.set(5, 10, 7.5)
    scene.add(dir)

    // Ball geometry
    const geometry = new THREE.SphereGeometry(1, 64, 64)

    // Simple material with slight shininess
    const material = new THREE.MeshStandardMaterial({
      color: 0x156289,
      emissive: 0x072534,
      metalness: 0.3,
      roughness: 0.4,
    })

    const ball = new THREE.Mesh(geometry, material)
    scene.add(ball)

    // Subtle environment reflection using a simple cube texture generated from the renderer
    // (keeps the example small and dependency free)

    // Controls
    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    controls.dampingFactor = 0.05
    controls.minDistance = 1.5
    controls.maxDistance = 10

    // Resize handling
    const handleResize = () => {
      if (!mount) return
      const w = mount.clientWidth
      const h = mount.clientHeight
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      renderer.setSize(w, h)
    }

    window.addEventListener("resize", handleResize)

    // Animation loop
    let reqId = 0
    const clock = new THREE.Clock()

    const animate = () => {
      const t = clock.getElapsedTime()
      // gentle rotation
      ball.rotation.y = t * 0.4
      ball.rotation.x = Math.sin(t * 0.3) * 0.05

      controls.update()
      renderer.render(scene, camera)
      reqId = requestAnimationFrame(animate)
    }
    animate()

    // Cleanup
    return () => {
      cancelAnimationFrame(reqId)
      window.removeEventListener("resize", handleResize)
      controls.dispose()
      geometry.dispose()
      ;(material as THREE.Material).dispose()
      renderer.dispose()
      if (renderer.domElement && mount.contains(renderer.domElement)) {
        mount.removeChild(renderer.domElement)
      }
    }
  }, [])

  return (
    <div style={{ width: "100%", height: "100vh", display: "block" }} ref={mountRef}>
      {/* Three.js mounts its canvas into this div */}
    </div>
  )
}
