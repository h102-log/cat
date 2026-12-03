//! WT 분할 창(`TermControl`)을 UI Automation으로 읽는다. 추적 스레드에서만 쓴다.
//! `TextPattern`·`CacheRequest`·이벤트 구독은 쓰지 않는다(CLAUDE.md "실험으로 확인된 구현 제약", 스펙 D7).
use std::ffi::c_void;

use cat_broker::state::Rect;
use windows::Win32::Foundation::HWND;
use windows::Win32::System::Com::{CLSCTX_INPROC_SERVER, COINIT_MULTITHREADED, CoCreateInstance, CoInitializeEx};
use windows::Win32::System::Ole::{SafeArrayAccessData, SafeArrayDestroy, SafeArrayGetLBound, SafeArrayGetUBound, SafeArrayUnaccessData};
use windows::Win32::System::Variant::VARIANT;
use windows::Win32::UI::Accessibility::{
    CUIAutomation8, IUIAutomation, IUIAutomation2, IUIAutomationCondition, IUIAutomationElement, TreeScope_Descendants, UIA_ClassNamePropertyId,
};
use windows::core::Interface;

// WT가 응답하지 않을 때 UIA 호출 하나가 추적 스레드를 붙잡아 두는 시간의 상한. 문서에 근거가 없는 시작값이다.
const TRANSACTION_TIMEOUT_MS: u32 = 2000;

pub struct Uia {
    automation: IUIAutomation,
    term_controls: IUIAutomationCondition,
}

/// 보관해 두고 주기마다 다시 읽는 분할 창 요소.
pub struct PaneElement {
    element: IUIAutomationElement,
    /// `42.263796.4.52` 꼴. 탭을 바꿨다 돌아와도 같다(experiments/05-geometry).
    pub runtime_id: String,
}

impl Uia {
    /// 부른 스레드를 COM 다중 스레드 아파트에 넣는다. tao가 STA로 쓰는 메인 스레드에서는 부르지 않는다.
    pub fn new() -> windows::core::Result<Uia> {
        unsafe {
            CoInitializeEx(None, COINIT_MULTITHREADED).ok()?;
            let automation: IUIAutomation = CoCreateInstance(&CUIAutomation8, None, CLSCTX_INPROC_SERVER)?;
            if let Ok(automation) = automation.cast::<IUIAutomation2>() {
                let _ = automation.SetTransactionTimeout(TRANSACTION_TIMEOUT_MS);
            }
            // 분할 창은 ClassName으로 찾는다. AutomationId는 비어 있다(experiments/01-uia-tree-dump).
            let term_controls = automation.CreatePropertyCondition(UIA_ClassNamePropertyId, &VARIANT::from("TermControl"))?;
            Ok(Uia { automation, term_controls })
        }
    }

    /// WT 창 하나에서 지금 보이는 분할 창을 모두 찾는다.
    /// WT 메모리를 늘리므로(experiments/06-cost) 매 주기 부르지 않는다. 부를 때는 `track::needs_refind`가 정한다.
    pub fn find_panes(&self, window: isize) -> Vec<PaneElement> {
        let mut panes = Vec::new();
        unsafe {
            let Ok(root) = self.automation.ElementFromHandle(HWND(window as *mut c_void)) else { return panes };
            let Ok(found) = root.FindAll(TreeScope_Descendants, &self.term_controls) else { return panes };
            for i in 0..found.Length().unwrap_or(0) {
                let Ok(element) = found.GetElement(i) else { continue };
                if let Some(runtime_id) = runtime_id(&element) {
                    panes.push(PaneElement { element, runtime_id });
                }
            }
        }
        panes
    }
}

impl PaneElement {
    /// 화면 좌표 사각형(물리 px). 요소가 사라졌거나 사각형이 비었으면 None.
    pub fn rect(&self) -> Option<Rect> {
        let r = unsafe { self.element.CurrentBoundingRectangle() }.ok()?;
        let rect = Rect { x: r.left, y: r.top, w: r.right - r.left, h: r.bottom - r.top };
        (rect.w > 0 && rect.h > 0).then_some(rect)
    }

    /// 분할 창의 현재 제목. `Name`은 시작 제목에 고정되고 `HelpText`가 현재 제목을 따라간다(experiments/03-name-pin, 04-handshake).
    pub fn help_text(&self) -> String {
        unsafe { self.element.CurrentHelpText() }.map(|text| text.to_string()).unwrap_or_default()
    }
}

fn runtime_id(element: &IUIAutomationElement) -> Option<String> {
    unsafe {
        let array = element.GetRuntimeId().ok()?;
        if array.is_null() {
            return None;
        }
        let mut id = None;
        let mut data = std::ptr::null_mut();
        if let (Ok(low), Ok(high)) = (SafeArrayGetLBound(array, 1), SafeArrayGetUBound(array, 1)) {
            if high >= low && SafeArrayAccessData(array, &mut data).is_ok() {
                let parts = std::slice::from_raw_parts(data as *const i32, (high - low + 1) as usize);
                id = Some(parts.iter().map(i32::to_string).collect::<Vec<_>>().join("."));
                let _ = SafeArrayUnaccessData(array);
            }
        }
        let _ = SafeArrayDestroy(array);
        id
    }
}
