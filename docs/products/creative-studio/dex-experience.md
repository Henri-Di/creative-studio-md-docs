<!-- STUDIO_MD_CREATIVE_STUDIO_DEX_EXPERIENCE_V1 -->

<div align="center">

  <img src="../../branding/studio-md/dex-2.0.png" width="260" alt="Dex - Studio M&D mascot" />

  <h1>Dex</h1>

  <h3>Interactive Engineering Experience</h3>

  <p>
    Creativity &middot; Graphics &middot; Engineering
  </p>

  <img src="../../branding/studio-md/accent-divider.svg" width="100%" alt="" />

</div>

## Concept

Dex is the mascot associated with Studio M&D.

Its identity connects visual storytelling, technical
exploration and interactive software engineering.

The combination of a prehistoric character and a
futuristic environment creates a distinctive institutional
visual language.

## Engineering scope

The interactive Dex experience combines multiple
graphical and behavioral responsibilities.

| Domain | Responsibility |
| :--- | :--- |
| Motion graph | Coordination of character movement |
| Character rendering | Graphical representation and visual consistency |
| Materials and shaders | Surface appearance and graphical refinement |
| Lighting | Scene visibility and environmental composition |
| Environment | Procedural vegetation and celestial effects |
| Runtime initialization | Predictable graphical setup |
| Adaptive quality | Rendering adjustments across device capabilities |

## Logical rendering model

```mermaid
flowchart TD
    A["Dex Experience"] --> B["Behavior and Motion"]
    A --> C["Scene Coordination"]

    B --> D["Character Animation"]

    C --> E["Character and Materials"]
    C --> F["Lighting and Environment"]
    C --> G["Rendering Quality"]

    D --> H["Rendering Runtime"]
    E --> H
    F --> H
    G --> H

    H --> I["WebGL Output"]

    classDef accent fill:#101827,stroke:#22d3ee,color:#ffffff
    classDef stage fill:#182033,stroke:#a78bfa,color:#ffffff

    class A,I accent
    class B,C,D,E,F,G,H stage
```

This diagram communicates the conceptual rendering
responsibilities, not the exact source implementation.

## Engineering quality objectives

### Visual stability

Character proportions and graphical composition should
remain consistent across supported devices and repeated
application initialization.

### Motion quality

Animation should maintain coherent movement without
unexpected visual deformation.

### Rendering performance

Graphical complexity should be balanced against:

- GPU capabilities.
- Device resources.
- Display resolution.
- Frame stability.
- Browser behavior.

### Accessibility

Reduced-motion preferences and progressive enhancement
should be considered during graphical evolution.

The interactive experience must complement rather than
obstruct essential institutional navigation.

## Artwork and runtime assets

The transparent Dex illustration displayed in this
documentation is an approved institutional asset.

It is maintained independently from the application's
graphical rendering implementation.

Publication of this artwork does not grant access to
proprietary rendering source code.

## Related documentation

- [Product overview](./overview.md)
- [Software architecture](./architecture.md)
- [Visual system](./visual-system.md)
- [Quality and delivery](./quality-and-delivery.md)
