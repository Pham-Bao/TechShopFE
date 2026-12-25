import React, { useEffect, useMemo, useState } from 'react';
import {
    Box,
    Button,
    Chip,
    Grid,
    IconButton,
    InputAdornment,
    Paper,
    Stack,
    TextField,
    Tooltip,
    Typography
} from '@mui/material';
import { DataGrid, GridColDef, GridRowSelectionModel } from '@mui/x-data-grid';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import KeyboardDoubleArrowRightIcon from '@mui/icons-material/KeyboardDoubleArrowRight';
import KeyboardDoubleArrowLeftIcon from '@mui/icons-material/KeyboardDoubleArrowLeft';
import SearchIcon from '@mui/icons-material/Search';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { enqueueSnackbar } from 'notistack';
import { format } from 'date-fns';
import Cookies from 'js-cookie';
import { LoaiChungTu, LoaiHangHoa } from '../../lib/appconst';
import KhoHangService, { DienThoaiKiemKeDto } from '../../services/kho_hang/KhoHangService';
import ConfirmDelete from '../../components/AlertDialog/ConfirmDelete';
import { listTrangThai } from '../dien_thoai/TrangThaiHangSelect';

// trạng thái được kiểm kê: mọi trạng thái trừ đã bán (2)
const lstTrangThaiKiem = listTrangThai.filter((x) => x.value !== 2);

const timTheoText = (x: DienThoaiKiemKeDto, text: string) => {
    const txt = text.trim().toLowerCase();
    if (!txt) return true;
    return [x.tenHangHoa, x.maHangHoa, x.imel].some((v) => (v ?? '').toLowerCase().includes(txt));
};

/**
 * Lập phiếu kiểm kê điện thoại: cột trái = máy chưa kiểm (mọi máy trừ đã bán), cột phải = máy đã kiểm (thấy máy).
 * Xác nhận: máy còn ở cột trái ghi nhận "Không thấy" -> phiếu có vấn đề. Không đổi trạng thái máy, không ảnh hưởng tồn kho.
 */
const Page_them_phieu_kiem_ke_dien_thoai = () => {
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const idPhieu = searchParams.get('id'); // mở lại phiếu kiểm kê tạm lưu
    const idChiNhanh = Cookies.get('IdChiNhanh') ?? null;

    const [maPhieu, setMaPhieu] = useState('');
    const [ngayLap, setNgayLap] = useState(format(new Date(), "yyyy-MM-dd'T'HH:mm"));
    const [ghiChu, setGhiChu] = useState('');
    const [isSaving, setIsSaving] = useState(false);
    const [isLoading, setIsLoading] = useState(true);
    const [isShowConfirm, setIsShowConfirm] = useState(false);
    const [isShowHuy, setIsShowHuy] = useState(false);

    const [lstMay, setLstMay] = useState<DienThoaiKiemKeDto[]>([]);
    const [daKiem, setDaKiem] = useState<Set<string>>(new Set()); // idDonViQuyDoi máy đã kiểm (thấy máy)
    // mở lại phiếu tạm lưu: máy đã có trong phiếu lần lưu trước (máy không có = máy mới, tô màu)
    const [idTrongPhieuCu, setIdTrongPhieuCu] = useState<Set<string> | null>(null);

    // lọc cột trái / phải
    const [txtTrai, setTxtTrai] = useState('');
    const [txtPhai, setTxtPhai] = useState('');
    const [trangThaiLoc, setTrangThaiLoc] = useState<number[]>(lstTrangThaiKiem.map((x) => x.value));
    const [chonTrai, setChonTrai] = useState<GridRowSelectionModel>([]);
    const [chonPhai, setChonPhai] = useState<GridRowSelectionModel>([]);

    useEffect(() => {
        (async () => {
            setIsLoading(true);
            try {
                const data = await KhoHangService.GetDienThoai_KiemKe();
                setLstMay(data);
                if (idPhieu) await moPhieuTamLuu(idPhieu, data);
            } finally {
                setIsLoading(false);
            }
        })();
    }, [idPhieu]);

    // phiếu tạm lưu: lấy lại máy đã kiểm; máy đã bán trong lúc đó tự bỏ khỏi phiếu
    const moPhieuTamLuu = async (id: string, data: DienThoaiKiemKeDto[]) => {
        const phieu = await KhoHangService.GetPhieuKho(id);
        if (!phieu) return;
        if (phieu.idLoaiChungTu !== LoaiChungTu.PHIEU_KIEM_KE || phieu.trangThai !== 1) {
            enqueueSnackbar('Phiếu đã hoàn thành, không sửa được', { variant: 'warning' });
            navigate('/phieu-kiem-kes');
            return;
        }
        if (!phieu.chiTiet.some((x) => x.idLoaiHangHoa === LoaiHangHoa.DIEN_THOAI)) {
            navigate(`/kiem-ke/tao-moi?id=${id}`, { replace: true });
            return;
        }
        setMaPhieu(phieu.maHoaDon ?? '');
        setGhiChu(phieu.ghiChuHD ?? '');
        if (phieu.ngayLapHoaDon) setNgayLap(format(new Date(phieu.ngayLapHoaDon), "yyyy-MM-dd'T'HH:mm"));

        const idHienCo = new Set(data.map((x) => x.idDonViQuyDoi));
        setIdTrongPhieuCu(new Set(phieu.chiTiet.map((x) => x.idDonViQuyDoi)));
        setDaKiem(
            new Set(
                phieu.chiTiet.filter((x) => x.soLuong > 0 && idHienCo.has(x.idDonViQuyDoi)).map((x) => x.idDonViQuyDoi)
            )
        );
        const soMayBo = phieu.chiTiet.filter((x) => !idHienCo.has(x.idDonViQuyDoi)).length;
        if (soMayBo > 0) {
            enqueueSnackbar(`Đã bỏ ${soMayBo} máy đã bán khỏi phiếu`, { variant: 'info' });
        }
    };

    const laMayMoi = (id: string) => idTrongPhieuCu != null && !idTrongPhieuCu.has(id);

    const lstTrai = useMemo(
        () =>
            lstMay.filter(
                (x) => !daKiem.has(x.idDonViQuyDoi) && trangThaiLoc.includes(x.trangThai) && timTheoText(x, txtTrai)
            ),
        [lstMay, daKiem, trangThaiLoc, txtTrai]
    );
    const lstPhai = useMemo(
        () => lstMay.filter((x) => daKiem.has(x.idDonViQuyDoi) && timTheoText(x, txtPhai)),
        [lstMay, daKiem, txtPhai]
    );
    const soMayMoi = useMemo(
        () => (idTrongPhieuCu ? lstMay.filter((x) => !idTrongPhieuCu.has(x.idDonViQuyDoi)).length : 0),
        [lstMay, idTrongPhieuCu]
    );

    const chuyenSangDaKiem = (ids: string[]) => {
        if (ids.length === 0) return;
        setDaKiem((prev) => new Set([...prev, ...ids]));
        setChonTrai((prev) => prev.filter((x) => !ids.includes(x.toString())));
    };
    const traVeChuaKiem = (ids: string[]) => {
        if (ids.length === 0) return;
        setDaKiem((prev) => new Set([...prev].filter((x) => !ids.includes(x))));
        setChonPhai((prev) => prev.filter((x) => !ids.includes(x.toString())));
    };

    const toggleTrangThai = (value: number) =>
        setTrangThaiLoc((prev) => (prev.includes(value) ? prev.filter((x) => x !== value) : [...prev, value]));

    // trangThai: 1.Tạm lưu, 3.Hoàn thành (ghi nhận máy không thấy, không đổi trạng thái máy)
    const savePhieuKiem = async (trangThai: number) => {
        if (isSaving) return;
        if (lstMay.length === 0) {
            enqueueSnackbar('Không có máy nào để kiểm kê', { variant: 'warning' });
            return;
        }
        setIsSaving(true);
        try {
            const result = await KhoHangService.SavePhieuKho({
                id: idPhieu,
                idLoaiChungTu: LoaiChungTu.PHIEU_KIEM_KE,
                idChiNhanh: idChiNhanh,
                maHoaDon: maPhieu,
                ngayLapHoaDon: ngayLap ? new Date(ngayLap).toISOString() : new Date().toISOString(),
                ghiChuHD: ghiChu,
                trangThai: trangThai,
                chiTiet: lstMay.map((x) => ({
                    idDonViQuyDoi: x.idDonViQuyDoi,
                    soLuong: daKiem.has(x.idDonViQuyDoi) ? 1 : 0,
                    tonLuyKe: 1
                }))
            });
            if (!result) return;
            const soKhongThay = lstMay.length - daKiem.size;
            enqueueSnackbar(
                trangThai === 1
                    ? `Đã tạm lưu phiếu kiểm kê ${result.maHoaDon ?? ''}`
                    : soKhongThay > 0
                    ? `Hoàn thành phiếu kiểm kê ${result.maHoaDon ?? ''}: không thấy ${soKhongThay} máy`
                    : `Hoàn thành phiếu kiểm kê ${result.maHoaDon ?? ''}: đủ máy`,
                { variant: trangThai !== 1 && soKhongThay > 0 ? 'warning' : 'success' }
            );
            navigate('/phieu-kiem-kes');
        } catch (error: any) {
            // lỗi từ Backend đã được httpService hiển thị
            if (!error?.response) {
                enqueueSnackbar(error?.message || 'Lưu phiếu kiểm kê thất bại', { variant: 'error' });
            }
        } finally {
            setIsSaving(false);
            setIsShowConfirm(false);
        }
    };

    // Hủy: bỏ phiếu đang lập; phiếu tạm lưu đang mở thì hủy luôn phiếu đó
    const huyPhieu = async () => {
        setIsShowHuy(false);
        if (idPhieu) {
            try {
                await KhoHangService.HuyPhieuKho([idPhieu]);
                enqueueSnackbar(`Đã hủy phiếu kiểm kê ${maPhieu}`, { variant: 'success' });
            } catch {
                // lỗi từ Backend đã được httpService hiển thị
                return;
            }
        }
        navigate('/phieu-kiem-kes');
    };

    const cellTrangThai = (value: number) => {
        const tt = listTrangThai.find((x) => x.value === value);
        return tt ? (
            <Chip
                size="small"
                label={tt.label}
                sx={{ backgroundColor: tt.bg, color: tt.color, fontWeight: 600, fontSize: 12 }}
            />
        ) : null;
    };

    const cellTenMay = (row: DienThoaiKiemKeDto) => (
        <Box sx={{ minWidth: 0 }}>
            <Stack direction="row" spacing={0.5} alignItems="center">
                <Typography noWrap sx={{ fontSize: 14, fontWeight: 700 }} title={row.tenHangHoa}>
                    {row.tenHangHoa}
                </Typography>
                {laMayMoi(row.idDonViQuyDoi) && (
                    <Chip size="small" label="Mới" color="warning" sx={{ height: 18, fontSize: 11 }} />
                )}
            </Stack>
            <Typography noWrap sx={{ fontSize: 12, color: '#6b7280' }}>
                {row.maHangHoa}
                {row.mau ? ` · ${row.mau}` : ''}
                {row.dungLuong ? ` · ${row.dungLuong}GB` : ''}
            </Typography>
        </Box>
    );

    const columnsTrai: GridColDef[] = [
        {
            field: 'tenHangHoa',
            headerName: 'Máy',
            flex: 1,
            minWidth: 170,
            sortable: false,
            renderCell: (p) => cellTenMay(p.row)
        },
        { field: 'imel', headerName: 'IMEI', width: 150, sortable: false },
        {
            field: 'trangThai',
            headerName: 'Trạng thái',
            width: 110,
            sortable: false,
            renderCell: (p) => cellTrangThai(p.value)
        },
        {
            field: 'action',
            headerName: '',
            width: 50,
            sortable: false,
            align: 'center',
            renderCell: (p) => (
                <Tooltip title="Đã kiểm (thấy máy)">
                    <IconButton
                        size="small"
                        onClick={() => chuyenSangDaKiem([p.row.idDonViQuyDoi])}
                        sx={{ color: 'var(--color-main)' }}>
                        <ArrowForwardIcon sx={{ fontSize: 18 }} />
                    </IconButton>
                </Tooltip>
            )
        }
    ];

    const columnsPhai: GridColDef[] = [
        {
            field: 'action',
            headerName: '',
            width: 50,
            sortable: false,
            align: 'center',
            renderCell: (p) => (
                <Tooltip title="Trả về chưa kiểm">
                    <IconButton
                        size="small"
                        onClick={() => traVeChuaKiem([p.row.idDonViQuyDoi])}
                        sx={{ color: '#9ca3af', '&:hover': { color: '#dc2626' } }}>
                        <ArrowBackIcon sx={{ fontSize: 18 }} />
                    </IconButton>
                </Tooltip>
            )
        },
        {
            field: 'tenHangHoa',
            headerName: 'Máy',
            flex: 1,
            minWidth: 170,
            sortable: false,
            renderCell: (p) => cellTenMay(p.row)
        },
        { field: 'imel', headerName: 'IMEI', width: 150, sortable: false },
        {
            field: 'trangThai',
            headerName: 'Trạng thái',
            width: 110,
            sortable: false,
            renderCell: (p) => cellTrangThai(p.value)
        }
    ];

    const gridSx = {
        border: 0,
        '& .MuiDataGrid-columnHeaders': { background: '#f8fafc' },
        '& .MuiDataGrid-columnHeaderTitle': { fontWeight: 800, fontSize: 13, color: '#4b5563' },
        '& .MuiDataGrid-cell, & .MuiDataGrid-columnHeader': { outline: 'none !important' },
        '& .row-may-moi': { backgroundColor: '#fffbeb' },
        '& .row-may-moi:hover': { backgroundColor: '#fef3c7' }
    };

    const gridProps = {
        loading: isLoading,
        checkboxSelection: true,
        disableColumnMenu: true,
        disableRowSelectionOnClick: true,
        rowHeight: 52,
        getRowId: (row: DienThoaiKiemKeDto) => row.idDonViQuyDoi,
        getRowClassName: (p: any) => (laMayMoi(p.row.idDonViQuyDoi) ? 'row-may-moi' : ''),
        // bản MIT tối đa 100 dòng / trang
        initialState: { pagination: { paginationModel: { pageSize: 100 } } },
        pageSizeOptions: [100],
        sx: gridSx
    };

    const soKhongThay = lstMay.length - daKiem.size;

    return (
        <>
            <ConfirmDelete
                isShow={isShowConfirm}
                title="Xác nhận kiểm kê điện thoại"
                mes={
                    soKhongThay > 0
                        ? `Đã kiểm ${daKiem.size}/${lstMay.length} máy. ${soKhongThay} máy chưa kiểm sẽ được ghi nhận "Không thấy" (phiếu có vấn đề), trạng thái máy không thay đổi. Bạn có chắc chắn muốn hoàn thành phiếu kiểm kê?`
                        : `Đã kiểm đủ ${lstMay.length} máy. Bạn có chắc chắn muốn hoàn thành phiếu kiểm kê?`
                }
                onOk={() => savePhieuKiem(3)}
                onCancel={() => setIsShowConfirm(false)}
            />
            <ConfirmDelete
                isShow={isShowHuy}
                title="Hủy phiếu kiểm kê"
                mes={
                    idPhieu
                        ? `Phiếu kiểm kê tạm lưu ${maPhieu} sẽ bị hủy. Bạn có chắc chắn?`
                        : 'Bỏ phiếu kiểm kê đang lập (chưa lưu)?'
                }
                onOk={huyPhieu}
                onCancel={() => setIsShowHuy(false)}
            />
            <Box sx={{ background: '#f5f6fa', minHeight: '100vh', p: 2 }}>
                <Paper elevation={0} sx={{ p: 1, borderRadius: 2, mb: 2 }}>
                    <Stack direction="row" alignItems="center" spacing={1}>
                        <IconButton onClick={() => navigate('/phieu-kiem-kes')}>
                            <ArrowBackIcon />
                        </IconButton>
                        <Typography sx={{ fontWeight: 800, fontSize: 18 }}>
                            {maPhieu ? `Kiểm kê điện thoại ${maPhieu}` : 'Lập phiếu kiểm kê điện thoại'}
                        </Typography>
                    </Stack>
                </Paper>

                {/* thông tin phiếu + thống kê + nút */}
                <Paper elevation={0} sx={{ borderRadius: 2, p: 2, mb: 2 }}>
                    <Grid container spacing={2} alignItems="center">
                        <Grid item xs={12} sm={6} md={2}>
                            <TextField
                                fullWidth
                                label="Mã phiếu"
                                size="small"
                                value={maPhieu || 'Tự động'}
                                InputProps={{ readOnly: true }}
                            />
                        </Grid>
                        <Grid item xs={12} sm={6} md={2.5}>
                            <TextField
                                fullWidth
                                type="datetime-local"
                                size="small"
                                label="Ngày kiểm kê"
                                InputLabelProps={{ shrink: true }}
                                value={ngayLap}
                                onChange={(e) => setNgayLap(e.target.value)}
                            />
                        </Grid>
                        <Grid item xs={12} md={3}>
                            <TextField
                                fullWidth
                                size="small"
                                label="Ghi chú"
                                value={ghiChu}
                                onChange={(e) => setGhiChu(e.target.value)}
                            />
                        </Grid>
                        <Grid item xs={12} md={2}>
                            <Stack direction="row" spacing={2}>
                                <Box>
                                    <Typography sx={{ fontSize: 12, color: '#6b7280' }}>Đã kiểm</Typography>
                                    <Typography sx={{ fontWeight: 800, color: '#16a34a' }}>
                                        {daKiem.size}/{lstMay.length}
                                    </Typography>
                                </Box>
                                <Box>
                                    <Typography sx={{ fontSize: 12, color: '#6b7280' }}>Chưa kiểm</Typography>
                                    <Typography sx={{ fontWeight: 800, color: '#dc2626' }}>{soKhongThay}</Typography>
                                </Box>
                            </Stack>
                        </Grid>
                        <Grid item xs={12} md={2.5}>
                            <Stack direction="row" spacing={1} justifyContent={{ md: 'flex-end' }}>
                                <Button
                                    variant="outlined"
                                    color="error"
                                    onClick={() => setIsShowHuy(true)}
                                    disabled={isSaving}
                                    sx={{ textTransform: 'none', fontWeight: 700 }}>
                                    Hủy
                                </Button>
                                <Button
                                    variant="outlined"
                                    onClick={() => savePhieuKiem(1)}
                                    disabled={isSaving || isLoading || lstMay.length === 0}
                                    sx={{ textTransform: 'none', fontWeight: 700 }}>
                                    Tạm lưu
                                </Button>
                                <Button
                                    variant="contained"
                                    onClick={() => setIsShowConfirm(true)}
                                    disabled={isSaving || isLoading || lstMay.length === 0}
                                    sx={{
                                        backgroundColor: 'var(--color-main)',
                                        textTransform: 'none',
                                        fontWeight: 800,
                                        boxShadow: 'none'
                                    }}>
                                    {isSaving ? 'Đang lưu...' : 'Xác nhận'}
                                </Button>
                            </Stack>
                        </Grid>
                    </Grid>
                    {soMayMoi > 0 && (
                        <Typography sx={{ mt: 1.5, fontSize: 13, color: '#b45309' }}>
                            Có {soMayMoi} máy mới phát sinh sau lần tạm lưu trước (dòng tô vàng, nhãn &quot;Mới&quot;).
                        </Typography>
                    )}
                </Paper>

                <Grid container spacing={1} alignItems="stretch">
                    {/* TRÁI: máy chưa kiểm */}
                    <Grid item xs={12} md={5.6}>
                        <Paper elevation={0} sx={{ borderRadius: 2, overflow: 'hidden', height: '100%' }}>
                            <Box sx={{ p: 1.5, borderBottom: '1px solid #edf0f5' }}>
                                <Typography sx={{ fontWeight: 800, mb: 1 }}>
                                    Máy chưa kiểm ({lstTrai.length})
                                </Typography>
                                <TextField
                                    fullWidth
                                    size="small"
                                    placeholder="Tìm theo tên, mã, IMEI"
                                    value={txtTrai}
                                    onChange={(e) => setTxtTrai(e.target.value)}
                                    InputProps={{
                                        startAdornment: (
                                            <InputAdornment position="start">
                                                <SearchIcon sx={{ fontSize: 18 }} />
                                            </InputAdornment>
                                        )
                                    }}
                                />
                                <Stack direction="row" spacing={0.75} sx={{ mt: 1, flexWrap: 'wrap', rowGap: 0.75 }}>
                                    {lstTrangThaiKiem.map((tt) => {
                                        const chon = trangThaiLoc.includes(tt.value);
                                        return (
                                            <Chip
                                                key={tt.value}
                                                size="small"
                                                label={tt.label}
                                                onClick={() => toggleTrangThai(tt.value)}
                                                variant={chon ? 'filled' : 'outlined'}
                                                sx={{
                                                    fontWeight: 600,
                                                    backgroundColor: chon ? tt.bg : 'transparent',
                                                    color: chon ? tt.color : '#9ca3af',
                                                    borderColor: chon ? tt.color : '#d1d5db'
                                                }}
                                            />
                                        );
                                    })}
                                </Stack>
                            </Box>
                            <Box sx={{ height: 620 }}>
                                <DataGrid
                                    {...gridProps}
                                    rows={lstTrai}
                                    columns={columnsTrai}
                                    rowSelectionModel={chonTrai}
                                    onRowSelectionModelChange={(m) => setChonTrai(m)}
                                    localeText={{ noRowsLabel: 'Không còn máy chưa kiểm' }}
                                />
                            </Box>
                        </Paper>
                    </Grid>

                    {/* GIỮA: chuyển các máy đã tích */}
                    <Grid item xs={12} md={0.8}>
                        <Stack
                            direction={{ xs: 'row', md: 'column' }}
                            spacing={1}
                            justifyContent="center"
                            alignItems="center"
                            sx={{ height: '100%' }}>
                            <Tooltip title="Chuyển máy đã tích sang Đã kiểm">
                                <span>
                                    <Button
                                        variant="contained"
                                        disabled={chonTrai.length === 0}
                                        onClick={() => chuyenSangDaKiem(chonTrai.map((x) => x.toString()))}
                                        sx={{
                                            minWidth: 0,
                                            px: 1.2,
                                            backgroundColor: 'var(--color-main)',
                                            boxShadow: 'none',
                                            flexDirection: 'column'
                                        }}>
                                        <KeyboardDoubleArrowRightIcon />
                                        {chonTrai.length > 0 && (
                                            <Typography sx={{ fontSize: 11 }}>{chonTrai.length}</Typography>
                                        )}
                                    </Button>
                                </span>
                            </Tooltip>
                            <Tooltip title="Trả máy đã tích về Chưa kiểm">
                                <span>
                                    <Button
                                        variant="outlined"
                                        disabled={chonPhai.length === 0}
                                        onClick={() => traVeChuaKiem(chonPhai.map((x) => x.toString()))}
                                        sx={{ minWidth: 0, px: 1.2, flexDirection: 'column' }}>
                                        <KeyboardDoubleArrowLeftIcon />
                                        {chonPhai.length > 0 && (
                                            <Typography sx={{ fontSize: 11 }}>{chonPhai.length}</Typography>
                                        )}
                                    </Button>
                                </span>
                            </Tooltip>
                        </Stack>
                    </Grid>

                    {/* PHẢI: máy đã kiểm */}
                    <Grid item xs={12} md={5.6}>
                        <Paper elevation={0} sx={{ borderRadius: 2, overflow: 'hidden', height: '100%' }}>
                            <Box sx={{ p: 1.5, borderBottom: '1px solid #edf0f5' }}>
                                <Typography sx={{ fontWeight: 800, mb: 1, color: '#16a34a' }}>
                                    Máy đã kiểm - thấy máy ({daKiem.size})
                                </Typography>
                                <TextField
                                    fullWidth
                                    size="small"
                                    placeholder="Tìm theo tên, mã, IMEI"
                                    value={txtPhai}
                                    onChange={(e) => setTxtPhai(e.target.value)}
                                    InputProps={{
                                        startAdornment: (
                                            <InputAdornment position="start">
                                                <SearchIcon sx={{ fontSize: 18 }} />
                                            </InputAdornment>
                                        )
                                    }}
                                />
                                {/* giữ chiều cao bằng cột trái (dòng chip lọc trạng thái) */}
                                <Box sx={{ height: 32 }} />
                            </Box>
                            <Box sx={{ height: 620 }}>
                                <DataGrid
                                    {...gridProps}
                                    rows={lstPhai}
                                    columns={columnsPhai}
                                    rowSelectionModel={chonPhai}
                                    onRowSelectionModelChange={(m) => setChonPhai(m)}
                                    localeText={{ noRowsLabel: 'Chưa kiểm máy nào' }}
                                />
                            </Box>
                        </Paper>
                    </Grid>
                </Grid>
            </Box>
        </>
    );
};

export default Page_them_phieu_kiem_ke_dien_thoai;
