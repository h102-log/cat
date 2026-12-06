//! WT 분할 창(`TermControl`)과 탭 머리(`TabItem`)를 UI Automation으로 읽는다. 추적 스레드에서만 쓴다.
//! `TextPattern`·`CacheRequest`·이벤트 구독은 쓰지 않는다(CLAUDE.md "실험으로 확인된 구현 제약", 스펙 D7).
use std::ffi::c_void;

use cat_broker::state::Rect;
use windows::Win32::Foundation::HWND;
use windows::Win32::System::Com::{CLSCTX_INPROC_SERVER, COINIT_MULTITHREADED, CoCreateInstance, CoInitializeEx};
use windows::Win32::System::Ole::{SafeArrayAccessData, SafeArrayDestroy, SafeArrayGetLBound, SafeArrayGetUBound, SafeArrayUnaccessData};
use windows::Win32::System::Variant::VARIANT;
use windows::Win32::UI::Accessibility::{
    CUIAutomation8, IUIAutomation, IUIAutomation2, IUIAutomationCondition, IUIAutomationElement, TreeScope_Descendants, UIA_ClassNamePropertyId,
    UIA_ControlTypePropertyId, UIA_SelectionItemIsSelectedPropertyId, UIA_TabItemControlTypeId,
};
use windows::core::Interface;

const TERM_CONTROL: &str = "TermControl";
// WT가 응답하지 않을 때 UIA 호출 하나가 추적 스레드를 붙잡아 두는 시간의 상한. 문서에 근거가 없는 시작값이다.
const TRANSACTION_TIMEOUT_MS: u32 = 2000;

pub struct Uia {
    automation: IUIAutomation,
    /// 분할 창이거나 탭 머리인 요소.
    panes_and_tabs: IUIAutomationCondition,
}

/// 보관해 두고 주기마다 다시 읽는 분할 창 요소.
pub struct PaneElement {
    element: IUIAutomationElement,
    /// `42.263796.4.52` 꼴. 탭을 바꿨다 돌아와도 같다(experiments/05-geometry).
    pub runtime_id: String,
}

/// 보관해 두고 필요할 때 다시 읽는 탭 머리 요소.
pub struct TabElement {
    element: IUIAutomationElement,
    /// 탭을 바꾸거나 순서를 옮겨도 같다(experiments/09-tab-heads).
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
            let term_controls = automation.CreatePropertyCondition(UIA_ClassNamePropertyId, &VARIANT::from(TERM_CONTROL))?;
            // 탭 머리는 ControlType으로 찾는다(experiments/09-tab-heads).
            let tab_items = automation.CreatePropertyCondition(UIA_ControlTypePropertyId, &VARIANT::from(UIA_TabItemControlTypeId.0))?;
            let panes_and_tabs = automation.CreateOrCondition(&term_controls, &tab_items)?;
            Ok(Uia { automation, panes_and_tabs })
        }
    }

    /// WT 창 하나에서 지금 보이는 분할 창과 탭 머리를 한 번의 `FindAll`로 모두 찾는다.
    /// WT 메모리를 늘리므로(experiments/06-cost) 매 주기 부르지 않는다. 부를 때는 `track::needs_refind`가 정한다.
    pub fn find(&self, window: isize) -> (Vec<PaneElement>, Vec<TabElement>) {
        let (mut panes, mut tabs) = (Vec::new(), Vec::new());
        unsafe {
            let Ok(root) = self.automation.ElementFromHandle(HWND(window as *mut c_void)) else { return (panes, tabs) };
            let Ok(found) = root.FindAll(TreeScope_Descendants, &self.panes_and_tabs) else { return (panes, tabs) };
            for i in 0..found.Length().unwrap_or(0) {
                let Ok(element) = found.GetElement(i) else { continue };
                let Some(runtime_id) = runtime_id(&element) else { continue };
                if element.CurrentClassName().is_ok_and(|class| class == TERM_CONTROL) {
                    panes.push(PaneElement { element, runtime_id });
                } else {
                    tabs.push(TabElement { element, runtime_id });
                }
            }
        }
        (panes, tabs)
    }
}

/// 화면 좌표 사각형(물리 px). 요소가 사라졌거나 사각형이 비었으면 None.
fn bounding_rect(element: &IUIAutomationElement) -> Option<Rect> {
    let r = unsafe { element.CurrentBoundingRectangle() }.ok()?;
    let rect = Rect { x: r.left, y: r.top, w: r.right - r.left, h: r.bottom - r.top };
    (rect.w > 0 && rect.h > 0).then_some(rect)
}

impl TabElement {
    /// 탭 머리의 화면 좌표 사각형. 닫힌 탭과 전체 화면에서는 None이다(experiments/09-tab-heads).
    pub fn rect(&self) -> Option<Rect> {
        bounding_rect(&self.element)
    }

    /// 지금 선택된 탭인지. 닫힌 탭의 요소는 마지막 값을 그대로 내므로 다시 찾은 직후의 요소에서만 읽는다.
    pub fn selected(&self) -> bool {
        unsafe { self.element.GetCurrentPropertyValue(UIA_SelectionItemIsSelectedPropertyId) }.is_ok_and(|value| bool::try_from(&value).unwrap_or(false))
    }
}

impl PaneElement {
    /// 화면 좌표 사각형(물리 px). 요소가 사라졌거나 사각형이 비었으면 None.
    pub fn rect(&self) -> Option<Rect> {
        bounding_rect(&self.element)
    }

    /// 분할 창의 현재 제목. `Name`은 시작 제목에 고정되고 `HelpText`가 현재 제목을 따라간다(experiments/03-name-pin, 04-handshake).
    pub fn help_text(&self) -> String {
        unsafe { self.element.CurrentHelpText() }.map(|text| text.to_string()).unwrap_or_default()
    }

    /// 이 분할 창에 키보드 포커스가 있는지. WT 창이 전경이 아니면 모두 거짓이다(experiments/01-uia-tree-dump).
    /// 보관한 요소의 속성 하나만 읽는다. 키를 쳤고 포커스가 든 방을 모를 때만 부른다(`rhythm::Focus`, specs/2026-12-06-work-rhythm.md D2).
    pub fn has_focus(&self) -> bool {
        unsafe { self.element.CurrentHasKeyboardFocus() }.is_ok_and(|focused| focused.as_bool())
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
