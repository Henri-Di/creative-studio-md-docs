<!-- STUDIO_MD_CREATIVE_STUDIO_ARCHITECTURE_V1 -->

# Creative Studio — Software Architecture

<img src="../../branding/studio-md/accent-divider.svg" width="100%" alt="" />

## Architectural overview

The institutional platform separates presentation,
internationalization, visual identity, interactive
graphics and delivery responsibilities.

The architecture is intended to support controlled
evolution without introducing unnecessary complexity.

## Logical architecture

```mermaid
flowchart TD
    A["Institutional Platform"]
    A --> B["Presentation and UI"]
    A --> C["Internationalization and SEO"]
    A --> D["Visual Design System"]
    A --> E["Dex Interactive Experience"]
    A --> F["Build and Delivery"]

    E --> G["Motion and Behavior"]
    E --> H["Rendering Runtime"]
    E --> I["Shaders and Materials"]
    E --> J["Environment and Lighting"]

    classDef main fill:#101827,stroke:#22d3ee,color:#ffffff
    classDef component fill:#182033,stroke:#a78bfa,color:#ffffff

    class A main
    class B,C,D,E,F,G,H,I,J component
```

The diagram represents logical responsibilities rather
than an exhaustive implementation or deployment topology.

## Architectural responsibilities

| Boundary | Responsibility |
| :--- | :--- |
| Presentation | Institutional navigation and user interfaces |
| Internationalization | Localized content and language-specific presentation |
| SEO | Metadata and structured information |
| Design system | Brand tokens, visual consistency and responsive behavior |
| Interactive runtime | WebGL scene lifecycle and graphical coordination |
| Motion | Character movement and behavioral presentation |
| Delivery | Build validation and deployment preparation |

## Technology ecosystem

| Technology | Responsibility |
| :--- | :--- |
| TypeScript | Application contracts and static typing |
| React | Component-based presentation |
| Vite | Development and build tooling |
| Three.js | Interactive graphical rendering |
| WebGL | Browser-based graphics |
| GLSL | Shader-based visual refinement |
| CSS and SVG | Visual composition and institutional identity |

## Architectural principles

- Separation of responsibilities.
- Explicit component boundaries.
- Type-safe application contracts.
- Controlled graphical complexity.
- Progressive enhancement.
- Responsive and accessible interfaces.
- Maintainable delivery configuration.

## Runtime boundaries

Institutional content should remain usable independently
of the availability or performance of interactive graphics.

The graphical experience should enhance the institutional
interface without becoming a mandatory dependency for
essential navigation or content.

These boundaries describe engineering intent and must
be evaluated through runtime validation.

## Deployment principles

The public architecture separates application construction
from deployment responsibilities.

Environment-specific configuration, operational
credentials and restricted infrastructure details are
outside the scope of this documentation.

## Trade-offs

| Decision | Benefit | Trade-off |
| :--- | :--- | :--- |
| Component-based UI | Maintainability and composition | Requires disciplined boundaries |
| Interactive WebGL | Distinctive digital experience | Additional GPU and runtime cost |
| Multilingual content | International accessibility | Translation maintenance |
| Adaptive rendering | Better device compatibility | More validation scenarios |
| Static delivery strategy | Reduced runtime complexity | Build-time content coordination |

## Architecture evolution

Architectural changes should be evaluated according to
maintainability, performance, accessibility and product
requirements.

Complexity should be introduced only when supported by
a concrete engineering or product need.

## Related documentation

- [Product overview](./overview.md)
- [Visual system](./visual-system.md)
- [Dex experience](./dex-experience.md)
- [Quality and delivery](./quality-and-delivery.md)
- [Publication governance](../../governance/publication-policy.md)
