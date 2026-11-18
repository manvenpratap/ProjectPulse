#!/usr/bin/env python3
"""
Verification suite for Perspective-powered Interactive Pivot Studio in ProjectPulse 2.0.
Verifies service contracts, row transformations, preset schemas, visual categories, and ReportView integration.
"""

import sys
import os
import re

PROJECT_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))

def test_service_exports():
    service_path = os.path.join(PROJECT_ROOT, "src", "services", "perspectiveService.ts")
    assert os.path.exists(service_path), f"perspectiveService.ts not found at {service_path}"
    with open(service_path, "r", encoding="utf-8") as f:
        content = f.read()

    assert "export async function getPerspectiveWorker" in content, "Missing getPerspectiveWorker export"
    assert "export function tasksToPerspectiveRows" in content, "Missing tasksToPerspectiveRows export"
    assert "export function deliveriesToPerspectiveRows" in content, "Missing deliveriesToPerspectiveRows export"
    assert "export function defectsToPerspectiveRows" in content, "Missing defectsToPerspectiveRows export"
    assert "export const PIVOT_PRESETS" in content, "Missing PIVOT_PRESETS export"
    print("✓ perspectiveService.ts exports verified")

def test_presets_configuration():
    service_path = os.path.join(PROJECT_ROOT, "src", "services", "perspectiveService.ts")
    with open(service_path, "r", encoding="utf-8") as f:
        content = f.read()

    # Core chart plugins
    expected_plugins = ["'Treemap'", "'Sunburst'", "'Y Bar'", "'Heatmap'", "'X/Y Scatter'", "'Datagrid'"]
    for plugin in expected_plugins:
        assert f"plugin: {plugin}" in content, f"Plugin {plugin} missing from presets"

    # Multi-dataset support
    assert "dataset: 'tasks'" in content, "Tasks presets missing"
    assert "dataset: 'deliveries'" in content, "Deliveries presets missing"
    assert "dataset: 'defects'" in content, "Defects presets missing"

    # Key preset IDs
    expected_preset_ids = [
        "tasks_module_treemap",
        "tasks_architecture_sunburst",
        "tasks_resource_workload",
        "tasks_priority_heatmap",
        "tasks_effort_scatter",
        "tasks_module_matrix",
        "deliveries_release_sunburst",
        "deliveries_variance_bar",
        "defects_severity_treemap",
        "defects_triage_heatmap",
    ]
    for pid in expected_preset_ids:
        assert f"id: '{pid}'" in content, f"Preset '{pid}' missing from PIVOT_PRESETS"

    print("✓ Rich visual PIVOT_PRESETS (Treemaps, Sunbursts, Heatmaps, Bars, Grids) verified")

def test_report_view_integration():
    report_view_path = os.path.join(PROJECT_ROOT, "src", "components", "reports", "ReportView.tsx")
    assert os.path.exists(report_view_path), f"ReportView.tsx not found at {report_view_path}"
    with open(report_view_path, "r", encoding="utf-8") as f:
        content = f.read()

    assert "import InteractivePivotStudio from './InteractivePivotStudio';" in content, "InteractivePivotStudio import missing"
    assert "'pivot'" in content, "pivot subtab missing in ReportType"
    assert "InteractivePivotStudio" in content, "InteractivePivotStudio component not rendered"
    assert "{ id: 'pivot', label: 'Pivot Studio'" in content, "Pivot Studio button missing in tab selector"
    assert "Focus Mode" in content, "Focus Mode button missing in ReportView PageHeader"
    print("✓ ReportView.tsx integration and dual Focus Mode verified")

def test_interactive_pivot_studio_component():
    studio_path = os.path.join(PROJECT_ROOT, "src", "components", "reports", "InteractivePivotStudio.tsx")
    assert os.path.exists(studio_path), f"InteractivePivotStudio.tsx not found at {studio_path}"
    with open(studio_path, "r", encoding="utf-8") as f:
        content = f.read()

    assert "perspective-viewer" in content, "perspective-viewer custom element not used"
    assert "activeDataset" in content, "Dataset selector state missing"
    assert "createPortal" in content, "createPortal missing for full-viewport Focus Mode"
    assert "tasksToPerspectiveRows" in content, "Task rows transformer missing"
    assert "deliveriesToPerspectiveRows" in content, "Deliveries rows transformer missing"
    assert "defectsToPerspectiveRows" in content, "Defects rows transformer missing"
    assert "filteredPresets" in content, "Preset gallery filter missing"
    assert "Exit Focus Mode" in content, "Exit Focus Mode button missing"
    print("✓ InteractivePivotStudio.tsx rich gallery & portal verified")

def test_css_container_styling():
    css_path = os.path.join(PROJECT_ROOT, "src", "index.css")
    with open(css_path, "r", encoding="utf-8") as f:
        content = f.read()

    assert "perspective-viewer" in content, "perspective-viewer CSS container rule missing in index.css"
    print("✓ perspective-viewer CSS sizing verified")

if __name__ == "__main__":
    print("Starting Perspective Pivot Studio Verification...")
    test_service_exports()
    test_presets_configuration()
    test_report_view_integration()
    test_interactive_pivot_studio_component()
    test_css_container_styling()
    print("\n🎉 ALL PERSPECTIVE PIVOT STUDIO TESTS PASSED!")
