"""Curated visual references and explicit design decisions."""
from io import BytesIO
import re
from urllib.parse import urlsplit
import uuid

from PIL import Image, ImageOps, UnidentifiedImageError
from pydantic import BaseModel, Field

from .directions import directions, _match
from .validation import add_source, scope_signature

MAX_UPLOAD = 4 * 1024 * 1024
MAX_UPLOADS = 6
MAX_PIXELS = 12_000_000
VISUAL_ROW = "approved-visual-direction"

CATALOGUE = [
    ("minimalist", "Minimalist", "Warm white, generous spacing and a quiet type hierarchy.", ["editorial", "services"]),
    ("futuristic", "Futuristic", "Dark surfaces, bright accents and a compact technical grid.", ["software", "technology"]),
    ("luxury", "Luxury", "Oversized serif type, a black ground and muted gold accents.", ["editorial", "catalogue"]),
    ("corporate", "Corporate", "Clear headings, a structured grid and cool blue tones.", ["services", "organisation"]),
    ("glass", "Glass layers", "Translucent panels and cool tones with layered surfaces.", ["software", "creative"]),
    ("bold", "Bold and creative", "Strong colour blocks, high contrast and expressive type.", ["creative", "portfolio"]),
]
PALETTES = [
    ("linen", "Linen and forest", ["#f3efe5", "#8da28f", "#254b3b"]),
    ("navy", "Navy and white", ["#ffffff", "#d7e5f1", "#203855"]),
    ("ink", "Ink and brass", ["#e9dfca", "#ad8343", "#282520"]),
    ("citrus", "Citrus and cobalt", ["#f7ea70", "#f79c77", "#2633a8"]),
]
LAYOUTS = {"single": "Single page", "grid": "Grid or bento", "dashboard": "Dashboard", "catalogue": "Product catalogue"}
ATTRIBUTES = ("Typography", "Spacing", "Palette", "Layout", "Imagery", "Motion")
OWN_ASSETS = "Original reference artwork created for Team TechChase"


def catalogue():
    return dict(
        assets=[dict(id=key, name=name, description=description, tags=tags, provenance=OWN_ASSETS)
                for key, name, description, tags in CATALOGUE],
        palettes=[dict(id=key, name=name, colors=colors) for key, name, colors in PALETTES],
        layouts=LAYOUTS, attributes=ATTRIBUTES, max_uploads=MAX_UPLOADS, max_upload_bytes=MAX_UPLOAD,
    )


class ReferenceLink(BaseModel):
    url: str = Field(max_length=900)
    label: str = Field(default="", max_length=100)


class Slide(BaseModel):
    name: str = Field(min_length=1, max_length=60, pattern=r"\S")
    theme: str = Field(min_length=1, max_length=90, pattern=r"^[^\r\n]+$")
    artwork: str = Field(default="", pattern=r"^(?:(?:bakery|jewellery|technology|studio|fashion|restaurant|health|education|property|hotel|portfolio)-[0-9])?$")
    icon: str = Field(default="Spark", pattern="^(Spark|Sun|Heart|Diamond|Star|Orbit|Leaf)$")
    font: str = Field(pattern="^(Arial|Georgia|Verdana|Trebuchet MS|Courier New|system-ui|serif|monospace)$")
    size: int = Field(ge=14, le=26)
    background: str = Field(pattern="^#[a-fA-F0-9]{6}$")
    accent: str = Field(pattern="^#[a-fA-F0-9]{6}$")
    ink: str = Field(pattern="^#[a-fA-F0-9]{6}$")
    icons: bool
    variation: int = Field(default=0, ge=0, le=19)
    weight: int = Field(default=600, ge=400, le=900)
    button: str = Field(default="", pattern="^(#[a-fA-F0-9]{6})?$")
    shape: str = Field(default="Square", pattern="^(Square|Pill|Outline)$")
    navigation: str = Field(default="Classic", pattern="^(Classic|Centered|Compact|Rail|Pills)$")
    composition: str = Field(default="Split", pattern="^(Split|Reverse|Full|Editorial|Play|Masthead|Gallery|Banner|Journal|Poster)$")
    photo: int | None = Field(default=None, ge=0, le=19)
    upload: str = Field(default="", pattern="^([0-9a-f]{32})?$")


class Direction(BaseModel):
    slides: list[Slide] = Field(default_factory=list, max_length=30)
    revision: int
    assets: list[str] = Field(default_factory=list, max_length=6)
    uploads: list[str] = Field(default_factory=list, max_length=MAX_UPLOADS)
    links: list[ReferenceLink] = Field(default_factory=list, max_length=5)
    palette: str = Field(default="", max_length=40)
    layout: str = Field(default="", max_length=40)
    attributes: dict[str, str] = Field(default_factory=dict, max_length=len(ATTRIBUTES))
    replaces: list[str] = Field(default_factory=list, max_length=100)
    confirm: bool = False


def clean_link(link):
    url = link.url.strip()
    if re.search(r"[\s\\\x00-\x1f\x7f]", url):
        raise ValueError("Use a complete HTTP or HTTPS link.")
    try:
        parsed = urlsplit(url)
        if parsed.scheme not in ("http", "https") or not parsed.hostname or parsed.username is not None:
            raise ValueError()
        parsed.port  # Validate a supplied port.
    except ValueError as error:
        raise ValueError("Use a complete HTTP or HTTPS link without embedded credentials.") from error
    return dict(url=url, label=link.label.strip() or parsed.hostname)


def empty_direction():
    return dict(assets=[], uploads=[], links=[], palette="", layout="", attributes={}, slides=[], replaces=[],
                approved=False, source=None)


def visual_view(project):
    return project.get("visuals", empty_direction())


def superseded(project, row):
    direction = visual_view(project)
    return direction["approved"] and direction.get("resolved", {}).get(row["id"]) == scope_signature(row)


def apply_direction(project, before, body, uploads):
    suggestions = directions(project.get("cleaned", project.get("original","")))
    allowed = {f"{suggestions['collection']}-{i}": name for i, name in enumerate(suggestions["names"])}
    # Older drafts may still carry a general style for a newly recognized industry.
    legacy = _match(project.get("cleaned", project.get("original","")))
    allowed.update({f"{legacy['collection']}-{i}": name for i, name in enumerate(legacy["names"])})
    saved = {(s.get("artwork"), s.get("theme")) for s in visual_view(project).get("slides", [])}
    for slide in body.slides:
        if slide.upload and (slide.upload not in body.uploads or slide.upload not in uploads):
            raise ValueError("Select an available image from this draft.")
        if slide.photo is not None and slide.photo >= (20 if slide.artwork.startswith("fashion-") else 10):
            raise ValueError("Unknown campaign photo.")
        if slide.artwork:
            if allowed.get(slide.artwork) != slide.theme and (slide.artwork, slide.theme) not in saved:
                raise ValueError("Select a style from this project's suggestions.")
        elif slide.theme not in {"Minimal", "Luxury", "Tech", "Corporate", "Creative"}:
            raise ValueError("Unknown page style.")
    assets = dict((key, name) for key, name, _, _ in CATALOGUE)
    palettes = {key: (name, colors) for key, name, colors in PALETTES}
    if (set(body.assets) - assets.keys() or set(body.uploads) - uploads.keys()
            or (body.palette and body.palette not in palettes)
            or (body.layout and body.layout not in LAYOUTS) or set(body.attributes) - set(ATTRIBUTES)):
        raise ValueError("A reference, palette, layout, or attribute is no longer available.")
    attributes = {k: v.strip() for k, v in body.attributes.items() if v.strip()}
    if any(len(v) > 600 for v in attributes.values()):
        raise ValueError("Keep each design attribute under 600 characters.")
    entered_links = (link for link in body.links if link.url.strip() or link.label.strip())
    links = list({item["url"]: item for item in map(clean_link, entered_links)}.values())
    prior = visual_view(project)
    unclear = {r["id"]: scope_signature(r) for r in before["rows"] if r["field"]=="Design" and r["status"]=="Unclear"}
    valid_targets = {**prior.get("resolved", {}), **unclear}
    if set(body.replaces) - valid_targets.keys():
        raise ValueError("A design decision changed. Reload before saving.")
    if body.confirm and not (body.slides or attributes or body.palette or body.layout):
        raise ValueError("Describe an attribute to carry forward or choose a palette or layout.")
    updated = dict(slides=[slide.model_dump() for slide in body.slides], assets=list(dict.fromkeys(body.assets)), uploads=list(dict.fromkeys(body.uploads)),
                   links=links, palette=body.palette, layout=body.layout, attributes=attributes,
                   replaces=list(dict.fromkeys(body.replaces)), approved=body.confirm, source=None)
    if {**prior, "source": None, "resolved": {}} == {**updated, "resolved": {}}:
        return False

    clear_approved_direction(project)
    if body.confirm:
        parts = [f"{key}: {value}" for key, value in attributes.items()]
        if body.palette:
            name, colors = palettes[body.palette]
            parts.append(f"Palette: {name} ({', '.join(colors)})")
        if body.layout:
            parts.append(f"Layout: {LAYOUTS[body.layout]}")
        for i, slide in enumerate(body.slides, 1):
            image = uploads[slide.upload] if slide.upload else f"photo {slide.photo+1}" if slide.photo is not None else "default photo"
            parts.append(f"Page {i} ({slide.name}) — {slide.theme}, {slide.font} {slide.size}px, "
                         f"text {slide.ink}, background {slide.background}, accent {slide.accent}, "
                         f"weight {slide.weight}, {slide.composition} layout, {slide.navigation} navigation, "
                         f"{slide.shape} button {slide.button or slide.accent}, {image}, "
                         f"icons {'on (' + slide.icon + ')' if slide.icons else 'off'}")
        source_text = ". ".join(parts)
        source = add_source(project, "Approved visual attributes", source_text)
        project["sources"][-1]["references"] = dict(
            catalogue=[dict(id=key, name=assets[key], provenance=OWN_ASSETS) for key in updated["assets"]],
            uploads=[dict(id=key, name=uploads[key], provenance="Client upload") for key in updated["uploads"]],
            links=links,
        )
        updated.update(source=source, resolved={key:valid_targets[key] for key in updated["replaces"]})
        project["rows"].append(dict(id=VISUAL_ROW, field="Design", quote=source_text,
                                    start=0, end=len(source_text), source=source,
                                    status="Confirmed", visual=True))
        project.setdefault("not_applicable", {}).pop("Design", None)
        if "Design" not in project["reviewed"]:
            project["reviewed"].append("Design")
    project["visuals"] = updated
    return True


def clear_approved_direction(project):
    if visual_view(project)["approved"]:
        project["reviewed"] = [field for field in project["reviewed"] if field != "Design"]
    project["rows"] = [r for r in project["rows"] if r["id"] != VISUAL_ROW]


def reference_summary(project):
    direction = visual_view(project)
    if not direction["approved"] or not any(r["id"] == VISUAL_ROW and r["status"] == "Confirmed" for r in project["rows"]):
        return []
    source = next((s for s in project["sources"] if s["id"] == direction["source"]), None)
    if not source:
        return []
    refs = source["references"]
    items = [f'{r["name"]} ({r["provenance"]})' for r in refs["catalogue"] + refs["uploads"]]
    items.extend(f'{r["label"]} ({r["url"]})' for r in refs["links"])
    return ["Design references (inspiration): " + "; ".join(items)] if items else []


def filename_label(name):
    leaf = re.split(r"[/\\]", name)[-1]
    return re.sub(r"[\x00-\x1f\x7f]", "", leaf).strip()[:120] or "Reference image"


def normalize_image(raw):
    """Return a fresh PNG made only from decoded pixels."""
    try:
        with Image.open(BytesIO(raw), formats=("PNG", "JPEG", "WEBP")) as image:
            width, height = image.size
            if not (1 <= width <= 4096 and 1 <= height <= 4096 and width * height <= MAX_PIXELS):
                raise ValueError("Use an image no larger than 4096 pixels per side and 12 megapixels.")
            if getattr(image, "is_animated", False):
                raise ValueError("Use a single still image.")
            clean = ImageOps.exif_transpose(image).convert("RGBA")
            clean.thumbnail((1600, 1600))
            background = Image.new("RGB", clean.size, "#ffffff")
            background.paste(clean, mask=clean.getchannel("A"))
            output = BytesIO()
            background.save(output, format="PNG")
            return output.getvalue(), *background.size
    except (UnidentifiedImageError, OSError, SyntaxError, Image.DecompressionBombError) as error:
        raise ValueError("Upload a valid PNG, JPEG, or WebP still image.") from error


def upload_id():
    return uuid.uuid4().hex

