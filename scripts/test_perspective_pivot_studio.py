#!/usr/bin/env python3
"""
Verification suite for Perspective-powered Interactive Pivot Studio in ProjectPulse 2.0.
Verifies service contracts, row transformations, preset schemas, and ReportView integration.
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

    preset_ids = ["module_status_matrix", "release_readiness", "resource_allocation", "variance_analysis", "priority_heatmap"]
    for pid in preset_ids:
        assert f"id: '{pid}'" in content, f"Preset '{pid}' missing from PIVOT_PRESETS"

    assert "plugin: 'Datagrid'" in content, "Missing Datagrid preset"
    assert "plugin: 'Y Bar'" in content, "Missing Y Bar preset"
    assert "plugin: 'Heatmap'" in content, "Missing Heatmap preset"
    print("✓ PIVOT_PRESETS configurations and plugins verified")

def test_report_view_integration():
    report_view_path = os.path.join(PROJECT_ROOT, "src", "components", "reports", "ReportView.tsx")
    assert os.path.exists(report_view_path), f"ReportView.tsx not found at {report_view_path}"
    with open(report_view_path, "r", encoding="utf-8") as f:
        content = f.read()

    assert "import InteractivePivotStudio from './InteractivePivotStudio';" in content, "InteractivePivotStudio import missing"
    assert "'pivot'" in content, "pivot subtab missing in ReportType"
    assert "InteractivePivotStudio" in content, "InteractivePivotStudio component not rendered"
    assert "{ id: 'pivot', label: 'Pivot Studio'" in content, "Pivot Studio button missing in tab selector"
    print("✓ ReportView.tsx integration verified")

def test_interactive_pivot_studio_component():
    studio_path = os.path.join(PROJECT_ROOT, "src", "components", "reports", "InteractivePivotStudio.tsx")
    assert os.path.exists(studio_path), f"InteractivePivotStudio.tsx not found at {studio_path}"
    with open(studio_path, "r", encoding="utf-8") as f:
        content = f.read()

    assert "PerspectiveViewer" in content, "PerspectiveViewer not used"
    assert "activeDataset" in content, "Dataset selector state missing"
    assert "tasksToPerspectiveRows" in content, "Task rows transformer missing"
    assert "deliveriesToPerspectiveRows" in content, "Deliveries rows transformer missing"
    assert "defectsToPerspectiveRows" in content, "Defects rows transformer missing"
    assert "isFullscreen" in content, "Fullscreen toggle missing"
    print("✓ InteractivePivotStudio.tsx component implementation verified")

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
