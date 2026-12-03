fn main() {
    // 웹뷰 페이지(../engine/dist)는 컴파일할 때 실행 파일에 내장된다. 페이지만 다시 빌드해도 내장분이 갱신되게 한다.
    println!("cargo:rerun-if-changed=../engine/dist");
    tauri_build::build()
}
