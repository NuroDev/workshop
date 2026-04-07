use std::cell::RefCell;
use std::io::Cursor;

use image::{ImageBuffer, ImageFormat, Rgba};

thread_local! {
    /// Result buffer for returning variable-length data to the JS host.
    static RESULT: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
}

/// Generate a white 1280x720 PNG image and store it in the result buffer.
/// Returns the byte length of the generated PNG.
#[no_mangle]
pub extern "C" fn generate_frame() -> u32 {
    let img = ImageBuffer::from_pixel(1280, 720, Rgba([255u8, 255, 255, 255]));

    let mut buf = Vec::new();
    img.write_to(&mut Cursor::new(&mut buf), ImageFormat::Png)
        .expect("PNG encoding failed");

    let len = buf.len() as u32;

    RESULT.with(|cell| {
        *cell.borrow_mut() = buf;
    });

    len
}

/// Returns a pointer to the result buffer for reading from JS.
#[no_mangle]
pub extern "C" fn get_result_ptr() -> *const u8 {
    RESULT.with(|cell| cell.borrow().as_ptr())
}
